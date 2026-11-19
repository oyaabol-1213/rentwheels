<?php

namespace App\Http\Controllers;

use App\Models\AdminAccount;
use App\Models\AdminAuditLog;
use App\Models\BookingPayment;
use App\Models\BookingPaymentEvent;
use App\Models\TourBooking;
use App\Models\VehicleBooking;
use App\Services\BookingPaymentService;
use App\Support\Accounts;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

class PaymentController extends Controller
{
    public function show(Request $request, BookingPayment $payment)
    {
        $booking = $this->booking($payment);
        abort_unless($this->mayAccess($request, $payment, $booking), 404);

        return response()->json([
            'payment' => $this->paymentData($payment),
            'booking' => $this->bookingData($payment, $booking),
            'gcash' => [
                'recipient' => config('payment.gcash_recipient'),
                'qr_image' => config('payment.gcash_qr_image'),
            ],
            'history' => $payment->events()->get()->map(fn (BookingPaymentEvent $event) => [
                'transaction_reference' => $event->transaction_reference,
                'action' => $event->action,
                'amount' => $event->amount,
                'reason' => $event->reason,
                'created_at' => $event->created_at,
            ]),
        ]);
    }

    public function submitReceipt(Request $request, BookingPayment $payment, BookingPaymentService $payments)
    {
        $data = $request->validate([
            'gcash_reference' => ['required', 'string', 'min:4', 'max:100'],
            'amount_paid' => ['required', 'numeric', 'gt:0'],
            'payment_date' => ['nullable', 'date', 'before_or_equal:today'],
            'receipt' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'access_token' => ['nullable', 'string', 'size:64'],
        ], [
            'receipt.mimes' => 'Payment receipt must be a JPG, JPEG, PNG, or WEBP image.',
            'receipt.max' => 'Payment receipt must be 5 MB or smaller.',
        ]);

        $booking = $this->booking($payment);
        abort_unless($this->mayAccess($request, $payment, $booking, $data['access_token'] ?? null), 404);
        abort_if($booking->status === 'Cancelled', 409, 'This booking was cancelled and its payment transaction is closed.');

        $path = $request->file('receipt')->store('payments/receipts', 'local');
        $paymentId = $payment->id;

        try {
            $updatedPayment = DB::transaction(function () use ($paymentId, $data, $path, $payments, $request) {
                $locked = BookingPayment::whereKey($paymentId)->lockForUpdate()->firstOrFail();
                $booking = $this->booking($locked);
                abort_unless($this->mayAccess($request, $locked, $booking, $data['access_token'] ?? null), 404);
                abort_if($booking->status === 'Cancelled', 409, 'This booking was cancelled and its payment transaction is closed.');

                if (! in_array($locked->status, ['Unpaid', 'Rejected', 'Verified'], true)) {
                    abort(409, 'This payment is already waiting for verification.');
                }

                $amount = round((float) $data['amount_paid'], 2);
                if (! in_array($amount, $payments->allowedAmounts($locked), true)) {
                    abort(422, 'Choose the deposit or full remaining balance amount.');
                }

                $transactionReference = $payments->newReference();
                $locked->transaction_reference = $transactionReference;
                $locked->amount_due = $amount;
                $locked->submitted_amount = $amount;
                $locked->gcash_reference = trim($data['gcash_reference']);
                $locked->receipt_path = $path;
                $locked->payment_date = $data['payment_date'] ?? null;
                $locked->status = 'Submitted';
                $locked->rejection_reason = null;
                $locked->submitted_at = now();
                $locked->verified_by = null;
                $locked->verified_at = null;
                $locked->save();

                BookingPaymentEvent::create([
                    'booking_payment_id' => $locked->id,
                    'transaction_reference' => $transactionReference,
                    'action' => 'submitted',
                    'amount' => $amount,
                    'gcash_reference' => $locked->gcash_reference,
                    'receipt_path' => $path,
                    'payment_date' => $locked->payment_date,
                    'actor_type' => 'customer',
                    'actor_id' => Auth::guard('web')->id(),
                ]);
                $this->audit('payment_receipt_submitted', $locked, ['amount' => $amount]);

                return $locked;
            });
        } catch (\Throwable $exception) {
            Storage::disk('local')->delete($path);
            throw $exception;
        }

        return response()->json([
            'message' => 'Receipt submitted. Your payment is waiting for administrator verification.',
            'payment' => $this->paymentData($updatedPayment),
        ]);
    }

    public function reportCashPayment(Request $request, BookingPayment $payment, BookingPaymentService $payments)
    {
        $staff = Auth::guard('admin')->user();
        abort_unless($staff instanceof AdminAccount && $staff->role === 'staff', 403);

        $data = $request->validate([
            'amount_received' => ['required', 'numeric', 'gt:0'],
        ]);

        $updated = DB::transaction(function () use ($payment, $payments, $staff, $data) {
            $locked = BookingPayment::whereKey($payment->id)->lockForUpdate()->firstOrFail();
            $booking = $this->booking($locked);
            abort_if($booking->status === 'Cancelled', 409, 'This booking was cancelled and cannot accept a cash payment.');
            abort_unless(in_array($locked->status, ['Unpaid', 'Rejected', 'Verified'], true), 409, 'This payment is already waiting for Admin reconciliation.');

            $amount = round((float) $data['amount_received'], 2);
            abort_unless(
                in_array($amount, $payments->allowedAmounts($locked), true),
                422,
                'Enter the deposit or full remaining balance received in store.'
            );

            $reference = $payments->newReference();
            $locked->transaction_reference = $reference;
            $locked->payment_method = 'Cash';
            $locked->amount_due = $amount;
            $locked->submitted_amount = $amount;
            $locked->status = 'Submitted';
            $locked->rejection_reason = null;
            $locked->submitted_at = now();
            $locked->verified_by = null;
            $locked->verified_at = null;
            $locked->save();

            BookingPaymentEvent::create([
                'booking_payment_id' => $locked->id,
                'transaction_reference' => $reference,
                'action' => 'cash_reported',
                'amount' => $amount,
                'actor_type' => 'staff',
                'actor_id' => $staff->id,
            ]);

            if (Schema::hasTable('admin_audit_logs')) {
                AdminAuditLog::create([
                    'actor_type' => 'staff',
                    'actor_id' => $staff->id,
                    'action' => 'cash_payment_reported',
                    'entity_type' => $locked->booking_type.'_payment',
                    'entity_id' => (string) $locked->id,
                    'details' => ['amount' => $amount, 'transaction_reference' => $reference],
                ]);
            }

            return $locked;
        });

        return response()->json([
            'message' => 'Cash payment recorded. It will count as paid after Admin reconciliation.',
            'payment' => $this->paymentData($updated),
        ]);
    }

    public function adminReceipt(BookingPayment $payment)
    {
        abort_unless(auth('admin')->user()?->isAdmin(), 403);
        abort_unless($payment->receipt_path && Storage::disk('local')->exists($payment->receipt_path), 404);

        $mimeType = Storage::disk('local')->mimeType($payment->receipt_path);
        abort_unless(in_array($mimeType, ['image/jpeg', 'image/png', 'image/webp'], true), 404);

        return response()->file(Storage::disk('local')->path($payment->receipt_path), [
            'Content-Type' => $mimeType,
            'Content-Disposition' => 'inline',
            'Cache-Control' => 'private, no-store, max-age=0',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function verify(Request $request, BookingPayment $payment)
    {
        return $this->moderate($request, $payment, true);
    }

    public function reject(Request $request, BookingPayment $payment)
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
        ]);

        return $this->moderate($request, $payment, false, trim($data['reason']));
    }

    private function moderate(Request $request, BookingPayment $payment, bool $approve, ?string $reason = null)
    {
        $admin = Auth::guard('admin')->user();
        abort_unless($admin instanceof AdminAccount && $admin->isAdmin(), 403);

        $updated = DB::transaction(function () use ($payment, $admin, $approve, $reason) {
            $locked = BookingPayment::whereKey($payment->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== 'Submitted') {
                abort(409, 'Only submitted payments can be verified or rejected.');
            }

            if ($approve) {
                $paid = round((float) $locked->amount_paid + (float) $locked->submitted_amount, 2);
                $locked->amount_paid = $paid;
                $locked->amount_due = max(0, round((float) $locked->total_amount - $paid, 2));
                if ($locked->payment_method === 'Cash' && $locked->amount_due > 0) {
                    $locked->payment_method = 'GCash';
                }
                $locked->status = 'Verified';
                $locked->verified_by = $admin->id;
                $locked->verified_at = now();
                $action = 'verified';
            } else {
                if ($locked->payment_method === 'Cash') {
                    $locked->payment_method = 'GCash';
                }
                $locked->status = 'Rejected';
                $locked->rejection_reason = $reason;
                $action = 'rejected';
            }
            $locked->save();

            BookingPaymentEvent::create([
                'booking_payment_id' => $locked->id,
                'transaction_reference' => $locked->transaction_reference,
                'action' => $action,
                'amount' => $locked->submitted_amount,
                'gcash_reference' => $locked->gcash_reference,
                'receipt_path' => $locked->receipt_path,
                'payment_date' => $locked->payment_date,
                'actor_type' => 'admin',
                'actor_id' => $admin->id,
                'reason' => $reason,
            ]);

            if (Schema::hasTable('admin_audit_logs')) {
                AdminAuditLog::create([
                    'actor_type' => 'admin',
                    'actor_id' => $admin->id,
                    'action' => 'payment_'.$action,
                    'entity_type' => $locked->booking_type.'_payment',
                    'entity_id' => (string) $locked->id,
                    'details' => array_filter([
                        'transaction_reference' => $locked->transaction_reference,
                        'amount' => $locked->submitted_amount,
                        'reason' => $reason,
                    ]),
                ]);
            }

            return $locked;
        });

        return response()->json([
            'message' => $approve ? 'Payment verified.' : 'Payment rejected. The customer may submit a new receipt.',
            'payment' => $this->paymentData($updated),
        ]);
    }

    private function booking(BookingPayment $payment): Model
    {
        return match ($payment->booking_type) {
            'vehicle' => VehicleBooking::with('vehicle')->findOrFail($payment->booking_id),
            'tour' => TourBooking::findOrFail($payment->booking_id),
            default => abort(404),
        };
    }

    private function mayAccess(Request $request, BookingPayment $payment, Model $booking, ?string $token = null): bool
    {
        if (Accounts::isAdmin(Accounts::current())) {
            return false;
        }

        if (Auth::guard('web')->check()) {
            return (int) $booking->user_id === (int) Auth::guard('web')->id();
        }

        $token ??= $request->query('access_token');

        return $payment->guest_token_hash !== null
            && is_string($token)
            && hash_equals($payment->guest_token_hash, hash('sha256', $token));
    }

    private function paymentData(BookingPayment $payment): array
    {
        return [
            'id' => $payment->id,
            'booking_type' => $payment->booking_type,
            'booking_reference' => $payment->booking_reference,
            'transaction_reference' => $payment->transaction_reference,
            'payment_method' => $payment->payment_method,
            'total_amount' => (float) $payment->total_amount,
            'deposit_amount' => (float) $payment->deposit_amount,
            'amount_due' => (float) $payment->amount_due,
            'amount_paid' => (float) $payment->amount_paid,
            'remaining_balance' => max(0, round((float) $payment->total_amount - (float) $payment->amount_paid, 2)),
            'submitted_amount' => $payment->submitted_amount,
            'gcash_reference' => $payment->gcash_reference,
            'payment_date' => $payment->payment_date,
            'status' => $payment->status,
            'receipt_submitted' => (bool) $payment->receipt_path,
            'rejection_reason' => $payment->rejection_reason,
            'submitted_at' => $payment->submitted_at,
            'verified_at' => $payment->verified_at,
        ];
    }

    private function bookingData(BookingPayment $payment, Model $booking): array
    {
        if ($payment->booking_type === 'vehicle') {
            /** @var VehicleBooking $booking */
            return [
                'type' => 'Vehicle Rental',
                'customer_name' => $booking->customer_name,
                'item' => $booking->vehicle_name,
                'status' => $booking->status,
                'image' => $booking->vehicle?->image
                    ? asset(ltrim($booking->vehicle->image, '/'))
                    : null,
                'schedule' => $booking->pickup_date.' – '.$booking->return_date,
                'duration' => $booking->rental_days.' day(s)',
                'pickup_location' => $booking->pickup_location,
                'pickup_time' => $booking->pickup_time,
                'add_ons' => $booking->add_ons ?? [],
            ];
        }

        /** @var TourBooking $booking */
        return [
            'type' => 'Tour Van',
            'customer_name' => $booking->full_name,
            'item' => $booking->route_name,
            'status' => $booking->status,
            'image' => null,
            'schedule' => $booking->tour_date,
            'duration' => $booking->guests,
            'pickup_location' => $booking->pickup_location,
            'pickup_time' => $booking->pickup_time,
            'add_ons' => $booking->add_ons ?? [],
        ];
    }

    private function audit(string $action, BookingPayment $payment, array $details = []): void
    {
        if (! Schema::hasTable('admin_audit_logs')) {
            return;
        }

        AdminAuditLog::create([
            'actor_type' => 'customer',
            'actor_id' => Auth::guard('web')->id(),
            'action' => $action,
            'entity_type' => $payment->booking_type.'_payment',
            'entity_id' => (string) $payment->id,
            'details' => $details,
        ]);
    }
}
