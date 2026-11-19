<?php

namespace App\Http\Controllers;

use App\Models\TourBooking;
use App\Models\Vehicle;
use App\Models\VehicleBooking;
use App\Models\AdminAuditLog;
use App\Models\BookingPayment;
use App\Models\BookingPaymentEvent;
use App\Services\BookingPaymentService;
use App\Support\Accounts;
use App\Support\Money;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

class BookingController extends Controller
{
    // Customer vehicle and Tour Van reservations, availability, and cancellations.
    private const ADMIN_BLOCK = "An Admin/Super Admin can't book or rent a vehicle.";

    // Philippine mobile number, e.g. 09123456789 or +639123456789 (spaces and dashes are removed first).
    private const PHONE_RULE = '/^(09|\+639)\d{9}$/';

    private function recordAudit(string $actorType, ?int $actorId, string $action, string $entityType, int $entityId, array $details = []): void
    {
        if (! Schema::hasTable('admin_audit_logs')) {
            return;
        }

        AdminAuditLog::create([
            'actor_type' => $actorType,
            'actor_id' => $actorId,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => (string) $entityId,
            'details' => $details,
        ]);
    }

    /** Remove spaces, dashes and brackets so "0912 345 6789" passes the phone rule. */
    private function cleanPhones(Request $request, array $fields): void
    {
        foreach ($fields as $field) {
            if ($request->filled($field)) {
                $request->merge([$field => preg_replace('/[\s\-()]/', '', (string) $request->input($field))]);
            }
        }
    }

    // Dates already occupied by active Tour Van reservations.
    public function tourAvailability(Request $request)
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
        ]);
        $from = Carbon::parse($data['from'] ?? today())->toDateString();
        $to = Carbon::parse($data['to'] ?? today()->addMonths(12))->toDateString();
        if (Carbon::parse($from)->diffInDays(Carbon::parse($to)) > 366) {
            return response()->json(['message' => 'Availability can only be requested for a 12-month period.'], 422);
        }

        return response()->json([
            'booked_dates' => TourBooking::where('status', '!=', 'Cancelled')
                ->whereBetween('tour_date', [$from, $to])
                ->orderBy('tour_date')
                ->pluck('tour_date')
                ->map(fn ($date) => Carbon::parse($date)->toDateString())
                ->values(),
        ]);
    }

    // Return the signed-in customer's vehicle and tour booking history.
    public function myBookings()
    {
        if (Accounts::isAdmin(Accounts::current())) {
            return response()->json(['message' => 'Admin and Staff accounts cannot make customer bookings.'], 403);
        }

        $userId = Auth::guard('web')->id();

        if (! $userId) {
            return response()->json(['vehicle_bookings' => [], 'tour_bookings' => []], 401);
        }

        $vehicleBookings = VehicleBooking::where('user_id', $userId)
            ->orderByDesc('created_at')
            ->get();
        $vehiclePayments = BookingPayment::where('booking_type', 'vehicle')
            ->whereIn('booking_id', $vehicleBookings->pluck('id'))
            ->get()
            ->keyBy('booking_id');
        $vehicleBookings = $vehicleBookings->map(fn ($booking) => [
                'id' => $booking->id,
                'type' => 'vehicle',
                'status' => $booking->status ?? 'Pending',
                'payment_status' => $booking->payment_status,
                'customer_name' => $booking->customer_name,
                'vehicle_name' => $booking->vehicle_name,
                'pickup_date' => $booking->pickup_date,
                'return_date' => $booking->return_date,
                'rental_days' => $booking->rental_days,
                'total_price' => $booking->total_price,
                'add_ons' => $booking->add_ons ?? [],
                'addon_total' => $booking->addon_total ?? Money::format(0),
                'created_at' => $booking->created_at?->toDateTimeString(),
                'phone' => $booking->phone,
                'license_number' => $booking->license_number,
                'pickup_time' => $booking->pickup_time,
                'pickup_location' => $booking->pickup_location,
                'notes' => $booking->notes,
                'payment' => $this->paymentSummary($vehiclePayments->get($booking->id)),
            ]);

        $tourBookings = TourBooking::where('user_id', $userId)
            ->orderByDesc('created_at')
            ->get();
        $tourPayments = BookingPayment::where('booking_type', 'tour')
            ->whereIn('booking_id', $tourBookings->pluck('id'))
            ->get()
            ->keyBy('booking_id');
        $tourBookings = $tourBookings->map(fn ($booking) => [
                'id' => $booking->id,
                'type' => 'tour',
                'status' => $booking->status ?? 'Pending',
                'payment_status' => $booking->payment_status,
                'customer_name' => $booking->full_name,
                'vehicle_name' => $booking->route_name,
                'pickup_date' => $booking->tour_date,
                'return_date' => $booking->tour_date,
                'rental_days' => 1,
                'total_price' => $booking->total_price ?? Money::format(0),
                'add_ons' => $booking->add_ons ?? [],
                'addon_total' => $booking->addon_total ?? Money::format(0),
                'created_at' => $booking->created_at?->toDateTimeString(),
                'guests' => $booking->guests,
                'phone' => $booking->phone,
                'pickup_time' => $booking->pickup_time,
                'pickup_location' => $booking->pickup_location,
                'emergency_contact' => $booking->emergency_contact,
                'emergency_phone' => $booking->emergency_phone,
                'notes' => $booking->notes,
                'payment' => $this->paymentSummary($tourPayments->get($booking->id)),
            ]);

        return response()->json([
            'vehicle_bookings' => $vehicleBookings,
            'tour_bookings' => $tourBookings,
        ]);
    }

    private function paymentSummary(?BookingPayment $payment): ?array
    {
        if (! $payment) {
            return null;
        }

        return [
            'id' => $payment->id,
            'booking_reference' => $payment->booking_reference,
            'transaction_reference' => $payment->transaction_reference,
            'payment_method' => $payment->payment_method,
            'status' => $payment->status,
            'amount_due' => (float) $payment->amount_due,
            'amount_paid' => (float) $payment->amount_paid,
            'remaining_balance' => max(0, round((float) $payment->total_amount - (float) $payment->amount_paid, 2)),
            'rejection_reason' => $payment->rejection_reason,
        ];
    }

    // Customers may cancel only their own pending reservations.
    public function cancelVehicleBooking(VehicleBooking $booking, BookingPaymentService $payments)
    {
        return $this->cancelPendingBooking($booking, 'vehicle', $payments);
    }

    // Cancel a tour reservation only when it belongs to the customer and is pending.
    public function cancelTourBooking(TourBooking $booking, BookingPaymentService $payments)
    {
        return $this->cancelPendingBooking($booking, 'tour', $payments);
    }

    private function cancelPendingBooking(Model $booking, string $type, BookingPaymentService $payments)
    {
        $userId = Auth::guard('web')->id();
        if ((int) $booking->user_id !== (int) $userId) {
            return response()->json(['message' => 'This booking does not belong to your account.'], 403);
        }

        return DB::transaction(function () use ($booking, $type, $payments, $userId) {
            $payment = BookingPayment::where('booking_type', $type)
                ->where('booking_id', $booking->id)
                ->lockForUpdate()
                ->first();

            $lockedBooking = $booking->newQuery()
                ->whereKey($booking->id)
                ->lockForUpdate()
                ->firstOrFail();
            if ((int) $lockedBooking->user_id !== (int) $userId) {
                return response()->json(['message' => 'This booking does not belong to your account.'], 403);
            }
            if (($lockedBooking->status ?? 'Pending') !== 'Pending') {
                return response()->json(['message' => 'Only pending bookings can be cancelled.'], 422);
            }
            if (($payment && (
                (float) $payment->amount_paid > 0
                || in_array($payment->status, ['Submitted', 'Verified'], true)
            )) || in_array($lockedBooking->payment_status, ['Submitted', 'Verified'], true)) {
                return response()->json([
                    'message' => 'This booking cannot be cancelled while a payment is submitted or after a deposit has been verified. Please contact RentWheels for assistance.',
                ], 422);
            }

            $lockedBooking->status = 'Cancelled';
            if (Schema::hasColumn($lockedBooking->getTable(), 'payment_status')) {
                $lockedBooking->payment_status = 'Cancelled';
            }
            $lockedBooking->save();

            if ($payment) {
                $reference = $payment->transaction_reference ?: $payments->newReference();
                $payment->transaction_reference = $reference;
                $payment->status = 'Cancelled';
                $payment->save();

                BookingPaymentEvent::create([
                    'booking_payment_id' => $payment->id,
                    'transaction_reference' => $reference,
                    'action' => 'cancelled',
                    'actor_type' => 'customer',
                    'actor_id' => $userId,
                    'reason' => 'Booking cancelled before any payment was verified.',
                ]);
                $this->recordAudit('customer', $userId, 'payment_cancelled', $type.'_payment', $payment->id, [
                    'booking_id' => $lockedBooking->id,
                ]);
            }

            $this->recordAudit('customer', $userId, 'booking_cancelled', $type.'_booking', $lockedBooking->id);

            return response()->json([
                'message' => 'Booking and unpaid payment transaction cancelled.',
            ]);
        });
    }

    // Validate availability and create a vehicle reservation with server-calculated pricing.
    public function storeVehicle(Request $request, BookingPaymentService $payments)
    {
        if (Accounts::isAdmin(Accounts::current())) {
            return response()->json(['message' => self::ADMIN_BLOCK], 403);
        }

        $this->cleanPhones($request, ['phone']);

        $data = $request->validate([
            'customer_name' => ['required', 'string', 'max:150'],
            'vehicle_id' => ['required', 'integer', 'exists:vehicles,id'],
            'pickup_date' => ['required', 'date', 'after_or_equal:today'],
            'return_date' => ['required', 'date', 'after_or_equal:pickup_date'],
            'phone' => ['required', 'string', 'regex:' . self::PHONE_RULE],
            'license_number' => ['required', 'string', 'regex:/^[A-Za-z0-9\- ]{5,20}$/'],
            'pickup_time' => ['required', 'date_format:H:i'],
            'pickup_location' => ['required', 'string', 'max:200'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'license_photo' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'payment_proof' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
            'payment_method' => ['required', 'in:GCash'],
            'agreed_to_policies' => ['required', 'accepted'],
        ], [
            'required' => 'Missing booking details.',
            'phone.regex' => 'Please enter a valid mobile number, like 09123456789.',
            'license_number.regex' => "Please enter a valid driver's license number (letters, numbers and dashes only).",
            'pickup_time.date_format' => 'Please choose a valid pick-up time.',
            'return_date.after_or_equal' => 'Invalid rental dates.',
            'pickup_date.after_or_equal' => 'Pick-up date cannot be in the past.',
        ]);

        $pickup = Carbon::parse($data['pickup_date'])->startOfDay();
        $return = Carbon::parse($data['return_date'])->startOfDay();
        $licenseImagePath = $request->hasFile('license_photo')
            ? $request->file('license_photo')->store('bookings/licenses', 'local')
            : null;
        $paymentProofPath = $request->hasFile('payment_proof')
            ? $request->file('payment_proof')->store('bookings/payments', 'local')
            : null;

        $result = DB::transaction(function () use ($data, $pickup, $return, $licenseImagePath, $paymentProofPath, $payments) {
            $vehicle = Vehicle::whereKey($data['vehicle_id'])->lockForUpdate()->firstOrFail();
            if (strcasecmp($vehicle->status, 'Unavailable') === 0) {
                return response()->json(['message' => 'This vehicle is currently unavailable.'], 422);
            }

            $hasOverlap = VehicleBooking::where(function ($query) use ($vehicle) {
                $query->where('vehicle_id', $vehicle->id)
                    ->orWhere(function ($legacy) use ($vehicle) {
                        $legacy->whereNull('vehicle_id')->where('vehicle_name', $vehicle->name);
                    });
            })
                ->where('status', '!=', 'Cancelled')
                ->where('pickup_date', '<=', $return->toDateString())
                ->where('return_date', '>=', $pickup->toDateString())
                ->exists();

            if ($hasOverlap) {
                return response()->json(['message' => 'This vehicle is already booked for part of the selected dates.'], 422);
            }

            $days = $pickup->diffInDays($return) + 1;
            $total = $days * Money::parse($vehicle->price_per_day);
            $booking = VehicleBooking::create([
                'user_id' => Auth::guard('web')->id(),
                'vehicle_id' => $vehicle->id,
                'customer_name' => trim($data['customer_name']),
                'vehicle_name' => $vehicle->name,
                'vehicle_price' => $vehicle->price_per_day,
                'pickup_date' => $pickup->toDateString(),
                'return_date' => $return->toDateString(),
                'rental_days' => $days,
                'total_price' => Money::format($total),
                'status' => 'Pending',
                'add_ons' => [],
                'addon_total' => Money::format(0),
                'phone' => $data['phone'],
                'license_number' => strtoupper(trim($data['license_number'])),
                'pickup_time' => $data['pickup_time'],
                'pickup_location' => trim($data['pickup_location']),
                'notes' => isset($data['notes']) ? trim($data['notes']) : null,
            ]);
            if ($licenseImagePath && Schema::hasColumn('vehicle_bookings', 'license_image_path')) {
                $booking->license_image_path = $licenseImagePath;
            }
            if (Schema::hasColumn('vehicle_bookings', 'payment_proof_path')) {
                $booking->payment_proof_path = $paymentProofPath;
            }
            if (Schema::hasColumn('vehicle_bookings', 'payment_status') && $paymentProofPath) {
                $booking->payment_status = 'Submitted';
            }
            $booking->save();
            $payment = $payments->initialize($booking, 'vehicle', false);
            $this->recordAudit('customer', Auth::guard('web')->id(), 'booking_created', 'vehicle_booking', $booking->id);
            if ($paymentProofPath) {
                $this->recordAudit('customer', Auth::guard('web')->id(), 'payment_proof_submitted', 'vehicle_booking', $booking->id, ['payment_status' => 'Submitted']);
            }

            return response()->json([
                'message' => 'Booking request submitted.',
                'booking' => $booking,
                'payment' => [
                    'id' => $payment['payment']->id,
                    'booking_reference' => $payment['payment']->booking_reference,
                    'transaction_reference' => $payment['payment']->transaction_reference,
                    'deposit_amount' => $payment['payment']->deposit_amount,
                    'access_token' => $payment['guest_token'],
                ],
            ], 201);
        });

        return $result;
    }

    // Validate the Tour Van reservation, add-ons, and server-calculated total.
    public function storeTour(Request $request, BookingPaymentService $payments)
    {
        if (Accounts::isAdmin(Accounts::current())) {
            return response()->json(['message' => self::ADMIN_BLOCK], 403);
        }

        $this->cleanPhones($request, ['phone', 'emergency_phone']);

        $data = $request->validate([
            'full_name' => ['required', 'string', 'max:150'],
            'phone' => ['required', 'string', 'regex:' . self::PHONE_RULE],
            'tour_date' => ['required', 'date', 'after_or_equal:today'],
            'guests' => ['required', 'string', 'max:30'],
            'route_name' => ['required', 'string', 'max:150', Rule::in(array_merge(array_keys(config('booking.tour_routes')), ['Custom Bicol itinerary']))],
            'notes' => ['nullable', 'string', 'max:2000'],
            'pickup_location' => ['required', 'string', 'max:200'],
            'pickup_time' => ['required', 'date_format:H:i'],
            'emergency_contact' => ['nullable', 'string', 'max:150'],
            'emergency_phone' => ['nullable', 'required_with:emergency_contact', 'regex:' . self::PHONE_RULE],
            'add_ons.pickup' => ['sometimes', 'boolean'],
            'add_ons.extra_stops' => ['sometimes', 'integer', 'min:0', 'max:20'],
            'payment_proof' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
            'payment_method' => ['required', 'in:GCash'],
            'agreed_to_policies' => ['required', 'accepted'],
        ], [
            'required' => 'Please complete the tour booking form.',
            'phone.regex' => 'Please enter a valid mobile number, like 09123456789.',
            'emergency_phone.regex' => 'Please enter a valid emergency contact number, like 09123456789.',
            'emergency_phone.required_with' => 'Please add the emergency contact number.',
            'pickup_time.date_format' => 'Please choose a valid pick-up time.',
        ]);

        $paymentProofPath = $request->hasFile('payment_proof')
            ? $request->file('payment_proof')->store('bookings/payments', 'local')
            : null;

        $result = DB::transaction(function () use ($data, $paymentProofPath, $payments) {
            $van = Vehicle::where('type', 'Tour Van')->orderBy('id')->lockForUpdate()->firstOrFail();
            if (strcasecmp($van->status, 'Unavailable') === 0) {
                return response()->json(['message' => 'The tour van is currently unavailable.'], 422);
            }

            $tourDate = Carbon::parse($data['tour_date'])->toDateString();
            $isBooked = TourBooking::where('tour_date', $tourDate)
                ->where('status', '!=', 'Cancelled')
                ->exists();
            if ($isBooked) {
                return response()->json(['message' => 'The tour van is already booked for this date.'], 422);
            }

            $addons = [];
            $addonTotal = 0;
            $addonInput = $data['add_ons'] ?? [];
            if (! empty($addonInput['pickup'])) {
                $pickupAddon = config('booking.addons.pickup');
                $addons[] = [
                    'key' => 'pickup',
                    'label' => $pickupAddon['label'],
                    'quantity' => 1,
                    'unit_price' => $pickupAddon['price'],
                    'total' => $pickupAddon['price'],
                ];
                $addonTotal += $pickupAddon['price'];
            }

            $extraStops = (int) ($addonInput['extra_stops'] ?? 0);
            if ($extraStops > 0) {
                $stopAddon = config('booking.addons.extra_stop');
                $addons[] = [
                    'key' => 'extra_stop',
                    'label' => $stopAddon['label'],
                    'quantity' => $extraStops,
                    'unit_price' => $stopAddon['price'],
                    'total' => $stopAddon['price'] * $extraStops,
                ];
                $addonTotal += $stopAddon['price'] * $extraStops;
            }

            $basePrice = config('booking.tour_routes.'.$data['route_name'])
                ?? Money::parse($van->price_per_day);
            $booking = TourBooking::create([
                'user_id' => Auth::guard('web')->id(),
                'full_name' => trim($data['full_name']),
                'phone' => trim($data['phone']),
                'tour_date' => $tourDate,
                'guests' => $data['guests'],
                'route_name' => trim($data['route_name']),
                'notes' => isset($data['notes']) ? trim($data['notes']) : null,
                'pickup_location' => trim($data['pickup_location']),
                'pickup_time' => $data['pickup_time'],
                'emergency_contact' => isset($data['emergency_contact']) ? trim($data['emergency_contact']) : null,
                'emergency_phone' => $data['emergency_phone'] ?? null,
                'status' => 'Pending',
                'add_ons' => $addons,
                'addon_total' => Money::format($addonTotal),
                'total_price' => Money::format($basePrice + $addonTotal),
            ]);
            if (Schema::hasColumn('tour_bookings', 'payment_proof_path')) {
                $booking->payment_proof_path = $paymentProofPath;
            }
            if (Schema::hasColumn('tour_bookings', 'payment_status') && $paymentProofPath) {
                $booking->payment_status = 'Submitted';
            }
            $booking->save();
            $payment = $payments->initialize($booking, 'tour', ! Auth::guard('web')->check());
            $actorType = Auth::guard('web')->check() ? 'customer' : 'guest';
            $this->recordAudit($actorType, Auth::guard('web')->id(), 'booking_created', 'tour_booking', $booking->id);
            if ($paymentProofPath) {
                $this->recordAudit($actorType, Auth::guard('web')->id(), 'payment_proof_submitted', 'tour_booking', $booking->id, ['payment_status' => 'Submitted']);
            }

            return response()->json([
                'message' => 'Tour booking request submitted.',
                'booking' => $booking,
                'payment' => [
                    'id' => $payment['payment']->id,
                    'booking_reference' => $payment['payment']->booking_reference,
                    'transaction_reference' => $payment['payment']->transaction_reference,
                    'deposit_amount' => $payment['payment']->deposit_amount,
                    'access_token' => $payment['guest_token'],
                ],
            ], 201);
        });

        return $result;
    }
}
