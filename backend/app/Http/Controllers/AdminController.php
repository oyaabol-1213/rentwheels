<?php

namespace App\Http\Controllers;

use App\Models\AdminAccount;
use App\Models\AdminAuditLog;
use App\Models\BookingPayment;
use App\Models\Review;
use App\Models\TourBooking;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleBooking;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AdminController extends Controller
{
    // Admin panel dashboard data and booking/fleet/account management actions.
    public function dashboard()
    {
        $vehicles = Vehicle::orderBy('id')->get(Vehicle::listingColumns());
        $isAdmin = auth('admin')->user()?->isAdmin() ?? false;

        return response()->json([
            'stats' => [
                'users' => $isAdmin ? User::count() : null,
                'vehicles' => $vehicles->count(),
                'vehicle_bookings' => VehicleBooking::count(),
                'tour_bookings' => TourBooking::count(),
            ],
            'vehicles' => $vehicles,
            'users' => $isAdmin ? User::orderByDesc('created_at')->get(['id', 'name', 'email', 'phone', 'created_at']) : [],
            'admins' => $isAdmin ? AdminAccount::orderByDesc('created_at')->get(['id', 'name', 'email', 'phone', 'role', 'created_at']) : [],
            'vehicle_bookings' => VehicleBooking::with('user:id,email')->orderByDesc('created_at')->get()
                ->map(function ($booking) use ($isAdmin) {
                    $data = $booking->toArray() + ['email' => $booking->user?->email];
                    if (! $isAdmin) {
                        unset($data['license_number'], $data['license_image_path']);
                    }
                    return $data;
                }),
            'tour_bookings' => TourBooking::with('user:id,email')->orderByDesc('created_at')->get()
                ->map(fn ($b) => $b->toArray() + ['email' => $b->user?->email]),
            'reviews' => $isAdmin
                ? Review::with('user:id,email')->orderByDesc('created_at')->get()
                    ->map(fn ($r) => $r->toArray() + ['email' => $r->user?->email])
                : [],
            'payments' => $this->payments(),
            'audit_logs' => $isAdmin && Schema::hasTable('admin_audit_logs')
                ? AdminAuditLog::orderByDesc('created_at')->limit(500)->get()
                : collect(),
        ]);
    }

    private function payments()
    {
        $payments = BookingPayment::orderByDesc('created_at')->get();
        $vehicleIds = $payments->where('booking_type', 'vehicle')->pluck('booking_id')->unique();
        $tourIds = $payments->where('booking_type', 'tour')->pluck('booking_id')->unique();
        $vehicleBookings = VehicleBooking::with('user:id,email')->whereIn('id', $vehicleIds)->get()->keyBy('id');
        $tourBookings = TourBooking::with('user:id,email')->whereIn('id', $tourIds)->get()->keyBy('id');

        return $payments->map(function (BookingPayment $payment) use ($vehicleBookings, $tourBookings) {
            $booking = $payment->booking_type === 'vehicle'
                ? $vehicleBookings->get($payment->booking_id)
                : $tourBookings->get($payment->booking_id);

            return [
                'id' => $payment->id,
                'type' => $payment->booking_type,
                'reference' => $payment->booking_reference,
                'transaction_reference' => $payment->transaction_reference,
                'customer' => $payment->booking_type === 'vehicle' ? $booking?->customer_name : $booking?->full_name,
                'email' => $booking?->user?->email,
                'description' => $payment->booking_type === 'vehicle' ? $booking?->vehicle_name : $booking?->route_name,
                'total' => $payment->total_amount,
                'deposit' => $payment->deposit_amount,
                'amount_paid' => $payment->amount_paid,
                'amount_due' => $payment->status === 'Verified' ? $payment->amount_due : $payment->submitted_amount ?? $payment->amount_due,
                'status' => $payment->status,
                'gcash_reference' => $payment->gcash_reference,
                'rejection_reason' => $payment->rejection_reason,
                'proof' => $payment->receipt_path,
                'created_at' => $payment->created_at,
            ];
        });
    }

    private function audit(string $action, string $entityType, $entityId, array $details = []): void
    {
        if (! Schema::hasTable('admin_audit_logs')) {
            return;
        }

        $admin = auth('admin')->user();
        AdminAuditLog::create([
            'actor_type' => 'admin',
            'actor_id' => $admin?->getAuthIdentifier(),
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $entityId === null ? null : (string) $entityId,
            'details' => $details,
        ]);
    }

    public function destroyUser(User $user)
    {
        $licensePaths = DB::transaction(function () use ($user) {
            $user = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $paths = Schema::hasColumn('vehicle_bookings', 'license_image_path')
                ? VehicleBooking::where('user_id', $user->id)->whereNotNull('license_image_path')->pluck('license_image_path')->all()
                : [];

            Review::where('user_id', $user->id)->update([
                'user_id' => null,
                'reviewer_name' => 'Deleted customer',
            ]);
            if (Schema::hasTable('vehicle_bookings') && Schema::hasColumn('vehicle_bookings', 'user_id')) {
                $updates = ['user_id' => null];
                if (Schema::hasColumn('vehicle_bookings', 'license_image_path')) {
                    $updates['license_image_path'] = null;
                }
                DB::table('vehicle_bookings')->where('user_id', $user->id)->update($updates);
            }
            if (Schema::hasTable('tour_bookings') && Schema::hasColumn('tour_bookings', 'user_id')) {
                DB::table('tour_bookings')->where('user_id', $user->id)->update(['user_id' => null]);
            }

            $this->audit('user_deleted', 'user', $user->id);
            $user->delete();

            return $paths;
        });

        foreach ($licensePaths as $path) {
            Storage::disk('local')->delete($path);
        }

        return response()->json(['message' => 'User account deleted successfully.']);
    }

    public function updateReviewStatus(Request $request, Review $review)
    {
        $data = $request->validate(['status' => ['required', 'in:Pending,Approved,Rejected']]);
        $previous = $review->status;
        $review->status = $data['status'];
        $review->save();
        $this->audit('review_status_changed', 'review', $review->id, [
            'from' => $previous,
            'to' => $review->status,
        ]);

        return response()->json(['message' => 'Review status updated.']);
    }

    public function updatePaymentStatus(Request $request, string $type, int $bookingId)
    {
        abort_unless(auth('admin')->user()?->isAdmin(), 403);

        $data = $request->validate(['status' => ['required', 'in:Unpaid,Submitted,Verified,Rejected']]);
        $model = match ($type) {
            'vehicle' => VehicleBooking::class,
            'tour' => TourBooking::class,
            default => null,
        };
        if (! $model) {
            return response()->json(['message' => 'Unknown booking type.'], 404);
        }

        $table = (new $model)->getTable();
        if (! Schema::hasColumn($table, 'payment_status')) {
            return response()->json(['message' => 'Payment management is not available until the database migration is applied.'], 409);
        }
        $booking = $model::findOrFail($bookingId);
        $previous = $booking->payment_status;
        $booking->payment_status = $data['status'];
        $booking->save();
        $this->audit('payment_status_changed', $type.'_booking', $booking->id, [
            'from' => $previous,
            'to' => $booking->payment_status,
        ]);

        return response()->json(['message' => 'Payment status updated.']);
    }

    public function destroyAdmin(AdminAccount $admin)
    {
        $actor = auth('admin')->user();
        if ($actor?->is($admin)) {
            return response()->json(['message' => 'You cannot delete the account you are currently using.'], 422);
        }

        return DB::transaction(function () use ($admin) {
            $admin = AdminAccount::whereKey($admin->id)->lockForUpdate()->firstOrFail();
            if ($admin->role === 'admin' && AdminAccount::where('role', 'admin')->lockForUpdate()->count() <= 1) {
                return response()->json(['message' => 'The last active Admin account cannot be deleted.'], 422);
            }

            $this->audit('admin_account_deleted', 'admin', $admin->id, ['role' => $admin->role]);
            $admin->delete();

            return response()->json(['message' => 'Admin account deleted.']);
        });
    }

    public function updateAdminRole(Request $request, AdminAccount $admin)
    {
        $data = $request->validate(['role' => ['required', 'in:admin,staff']]);
        $actor = auth('admin')->user();
        if ($actor?->is($admin) && $data['role'] !== $admin->role) {
            return response()->json(['message' => 'You cannot change your own account role.'], 422);
        }

        return DB::transaction(function () use ($admin, $data) {
            $admin = AdminAccount::whereKey($admin->id)->lockForUpdate()->firstOrFail();
            if ($admin->role === 'admin' && $data['role'] === 'staff'
                && AdminAccount::where('role', 'admin')->lockForUpdate()->count() <= 1) {
                return response()->json(['message' => 'The last active Admin account cannot be demoted.'], 422);
            }

            $previous = $admin->role;
            $admin->role = $data['role'];
            $admin->save();
            $this->audit('admin_role_changed', 'admin', $admin->id, ['from' => $previous, 'to' => $admin->role]);

            return response()->json(['message' => 'Account role updated.']);
        });
    }

    public function downloadBookingAttachment(string $type, int $bookingId, string $attachment)
    {
        $model = match ($type) {
            'vehicle' => VehicleBooking::class,
            'tour' => TourBooking::class,
            default => null,
        };
        if (! $model || ! in_array($attachment, ['license', 'payment-proof'], true)) {
            abort(404);
        }
        if ($attachment === 'license' && $type !== 'vehicle') {
            abort(404);
        }
        if ($attachment === 'license' && ! auth('admin')->user()?->isAdmin()) {
            abort(403);
        }

        $booking = $model::findOrFail($bookingId);
        $column = $attachment === 'license' ? 'license_image_path' : 'payment_proof_path';
        if (! Schema::hasColumn((new $model)->getTable(), $column)) {
            abort(404);
        }
        $path = $booking->{$column};
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->download($path);
    }

    // Change vehicle booking status while checking overlaps before confirmation.
    public function updateVehicleBookingStatus(Request $request, VehicleBooking $booking)
    {
        $data = $request->validate([
            'status' => ['required', 'in:Pending,Confirmed,Cancelled,Completed'],
        ]);

        return DB::transaction(function () use ($booking, $data) {
            $booking = VehicleBooking::whereKey($booking->id)->lockForUpdate()->firstOrFail();

            if ($data['status'] === 'Confirmed') {
                $vehicleQuery = Vehicle::query()->lockForUpdate();
                if ($booking->vehicle_id) {
                    $vehicleQuery->whereKey($booking->vehicle_id);
                } else {
                    $vehicleQuery->where('name', $booking->vehicle_name);
                }
                $vehicleQuery->first();

                $overlap = VehicleBooking::whereKeyNot($booking->id)
                    ->where(function ($query) use ($booking) {
                        $query->where('vehicle_id', $booking->vehicle_id)
                            ->orWhere(function ($legacy) use ($booking) {
                                $legacy->whereNull('vehicle_id')->where('vehicle_name', $booking->vehicle_name);
                            });
                    })
                    ->where('status', '!=', 'Cancelled')
                    ->where('pickup_date', '<=', $booking->return_date)
                    ->where('return_date', '>=', $booking->pickup_date)
                    ->exists();

                if ($overlap) {
                    return response()->json(['message' => 'This booking overlaps another active reservation and cannot be confirmed.'], 422);
                }
            }

            $previous = $booking->status;
            $booking->status = $data['status'];
            $booking->save();
            $this->audit('booking_status_changed', 'vehicle_booking', $booking->id, [
                'from' => $previous,
                'to' => $booking->status,
            ]);

            return response()->json(['message' => 'Vehicle booking status updated.']);
        });
    }

    // Change Tour Van booking status while preventing duplicate-date confirmation.
    public function updateTourBookingStatus(Request $request, TourBooking $booking)
    {
        $data = $request->validate([
            'status' => ['required', 'in:Pending,Confirmed,Cancelled,Completed'],
        ]);

        return DB::transaction(function () use ($booking, $data) {
            $booking = TourBooking::whereKey($booking->id)->lockForUpdate()->firstOrFail();

            if ($data['status'] === 'Confirmed') {
                Vehicle::where('type', 'Tour Van')->orderBy('id')->lockForUpdate()->first();

                $overlap = TourBooking::whereKeyNot($booking->id)
                    ->where('tour_date', $booking->tour_date)
                    ->where('status', '!=', 'Cancelled')
                    ->exists();

                if ($overlap) {
                    return response()->json(['message' => 'The tour van is already reserved for this date and cannot be confirmed.'], 422);
                }
            }

            $previous = $booking->status;
            $booking->status = $data['status'];
            $booking->save();
            $this->audit('booking_status_changed', 'tour_booking', $booking->id, [
                'from' => $previous,
                'to' => $booking->status,
            ]);

            return response()->json(['message' => 'Tour booking status updated.']);
        });
    }

    // Super-admin account and fleet-management actions.
    public function storeAdmin(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:191', 'unique:admin_accounts,email', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6'],
            'role' => ['nullable', 'in:admin,staff'],
        ], [
            'required' => 'Please complete the admin account form.',
            'email.unique' => 'That email is already in use.',
        ]);

        $admin = AdminAccount::create([
            'name' => trim($data['name']),
            'email' => trim($data['email']),
            'password' => Hash::make($data['password']),
            'role' => $data['role'] ?? 'staff',
        ]);
        $this->audit('admin_account_created', 'admin', $admin->id, ['email' => $admin->email]);

        return response()->json(['message' => 'Admin account created successfully.'], 201);
    }

    // Add a fleet record and optionally save its photo for the public catalog.
    public function storeVehicle(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'type' => ['required', 'string', 'max:50'],
            'category' => ['required', 'string', 'max:100'],
            'price_per_day' => ['required', 'string', 'max:50'],
            'status' => ['nullable', 'in:Available,Limited,Unavailable'],
            'details' => ['nullable', 'string', 'max:2000'],
            'image' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ], [
            'required' => 'Please complete the vehicle form.',
            'image.mimes' => 'Please upload a JPG, PNG, or WEBP photo.',
            'image.max' => 'The vehicle photo must be 4 MB or smaller.',
            'image.uploaded' => 'The photo could not be uploaded. Please try a smaller file.',
        ]);

        // Accept "2400", "Php 2,400" or "Php 2,400.00" and always save it the same way.
        $price = Money::parse($data['price_per_day']);
        if ($price <= 0) {
            return response()->json(['message' => 'Please enter a valid rate per day.'], 422);
        }

        // Save the photo in public/uploads/vehicles (same idea as profile photos).
        $imagePath = null;
        if ($request->hasFile('image')) {
            $file = $request->file('image');
            $fileName = 'vehicle_' . time() . '_' . Str::lower(Str::random(6)) . '.' . $file->extension();
            $file->move(public_path('uploads/vehicles'), $fileName);
            $imagePath = 'uploads/vehicles/' . $fileName;
        }

        $vehicleData = [
            'name' => trim($data['name']),
            'type' => trim($data['type']),
            'category' => trim($data['category']),
            'price_per_day' => Money::format($price),
            'status' => $data['status'] ?? 'Available',
        ];

        // Store detail chips as a normalized comma-separated string for the catalog.
        if (Schema::hasColumn('vehicles', 'details')) {
            $vehicleData['details'] = collect(explode(',', $data['details'] ?? ''))
                ->map(fn ($detail) => trim($detail))
                ->filter()
                ->implode(', ');
        }

        if (Vehicle::hasImageColumn()) {
            $vehicleData['image'] = $imagePath;
        }

        $vehicle = Vehicle::create($vehicleData);
        $this->audit('vehicle_created', 'vehicle', $vehicle->id, ['name' => $vehicle->name]);

        return response()->json(['message' => 'Vehicle added successfully.'], 201);
    }

    // Update vehicle availability for the public fleet and booking forms.
    public function updateVehicleStatus(Request $request, Vehicle $vehicle)
    {
        $data = $request->validate([
            'status' => ['required', 'in:Available,Limited,Unavailable'],
        ]);

        $previous = $vehicle->status;
        $vehicle->status = $data['status'];
        $vehicle->save();
        $this->audit('vehicle_status_changed', 'vehicle', $vehicle->id, [
            'from' => $previous,
            'to' => $vehicle->status,
        ]);

        return response()->json(['message' => $vehicle->name . ' is now marked as ' . $data['status'] . '.']);
    }

    // Remove a fleet record and its uploaded photo.
    public function destroyVehicle(Vehicle $vehicle)
    {
        $this->audit('vehicle_deleted', 'vehicle', $vehicle->id, ['name' => $vehicle->name]);
        // Remove the uploaded photo too, so the folder does not fill up with unused files.
        if (Vehicle::hasImageColumn() && $vehicle->image && str_starts_with($vehicle->image, 'uploads/vehicles/')) {
            File::delete(public_path($vehicle->image));
        }

        $vehicle->delete();
        return response()->json(['message' => 'Vehicle deleted successfully.']);
    }
}
