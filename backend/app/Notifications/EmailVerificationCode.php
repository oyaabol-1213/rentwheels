<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

// Email Verification
class EmailVerificationCode extends Notification
{
    use Queueable;

    // Email Verification
    public function __construct(public readonly string $code, public readonly int $expiresInMinutes = 5)
    {
    }

    // Email Verification
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    // Email Verification
    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Your RentWheels verification code')
            ->greeting('Verify your email')
            ->line('Thanks for signing up with RentWheels. Enter this 6-digit code to verify your email address:')
            ->line($this->code)
            ->line("This code expires in {$this->expiresInMinutes} minutes. If you did not create a RentWheels account, you can ignore this email.");
    }
}
