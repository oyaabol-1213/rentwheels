<?php

namespace App\Services;

use App\Models\BookingPayment;
use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class BookingPaymentService
{
    /**
     * Create one payment summary per booking and a private access token for guest tour bookings.
     *
     * @return array{payment: BookingPayment, guest_token: ?string}
     */
    public function initialize(Model $booking, string $type, bool $isGuest): array
    {
        $total = round(Money::parse((string) $booking->total_price), 2);
        $percent = min(100, max(1, (int) config('payment.deposit_percent', 50)));
        $deposit = round($total * $percent / 100, 2);
        $guestToken = $isGuest ? Str::random(64) : null;

        $payment = BookingPayment::create([
            'booking_type' => $type,
            'booking_id' => $booking->id,
            'booking_reference' => strtoupper(($type === 'vehicle' ? 'V-' : 'T-').$booking->id),
            'transaction_reference' => $this->newReference(),
            'payment_method' => 'GCash',
            'total_amount' => $total,
            'deposit_amount' => $deposit,
            'amount_due' => $deposit,
            'amount_paid' => 0,
            'status' => 'Unpaid',
            'guest_token_hash' => $guestToken ? hash('sha256', $guestToken) : null,
        ]);

        return ['payment' => $payment, 'guest_token' => $guestToken];
    }

    public function newReference(): string
    {
        return 'RW-'.now()->format('ymd').'-'.Str::upper(Str::random(8));
    }

    /**
     * @return list<float>
     */
    public function allowedAmounts(BookingPayment $payment): array
    {
        $remaining = max(0, round((float) $payment->total_amount - (float) $payment->amount_paid, 2));
        if ($remaining <= 0) {
            return [];
        }

        if ($payment->status === 'Verified' || (float) $payment->amount_paid > 0) {
            return [$remaining];
        }

        $amounts = array_map(
            static fn ($amount) => round((float) $amount, 2),
            [$payment->deposit_amount, $remaining]
        );

        return array_values(array_unique(array_filter($amounts, static fn ($amount) => $amount > 0)));
    }
}
