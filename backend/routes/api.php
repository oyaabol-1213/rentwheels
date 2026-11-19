<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BookingController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\ReviewController;
use App\Http\Controllers\VehicleController;
use Illuminate\Support\Facades\Route;

// "web" gives us session cookies + CSRF (XSRF-TOKEN cookie) for the React SPA.
Route::middleware('web')->group(function () {
    // Session / identity
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
    Route::post('/signup', [AuthController::class, 'signup'])->middleware('throttle:10,1');
    Route::post('/verify-email-otp', [AuthController::class, 'verifyEmailOtp'])->middleware('throttle:10,1');
    Route::post('/resend-email-otp', [AuthController::class, 'resendEmailOtp'])->middleware('throttle:5,1');
    Route::post('/forgot-password', [AuthController::class, 'sendPasswordResetCode'])->middleware('throttle:10,1');
    Route::post('/verify-password-reset-code', [AuthController::class, 'verifyPasswordResetCode'])->middleware('throttle:10,1');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:10,1');
    Route::post('/logout', [AuthController::class, 'logout']);

    // Public fleet, vehicle availability, reviews, and payment endpoints.
    Route::get('/vehicles', [VehicleController::class, 'index']);
    Route::get('/vehicles/{vehicle}/availability', [VehicleController::class, 'availability']);
    Route::get('/reviews', [ReviewController::class, 'index']);
    Route::get('/payments/{payment}', [PaymentController::class, 'show']);
    Route::post('/payments/{payment}/receipt', [PaymentController::class, 'submitReceipt'])->middleware('throttle:10,1');

    Route::get('/tour-bookings/availability', [BookingController::class, 'tourAvailability']);

    // Customer account, profile, review, and booking endpoints.
    Route::middleware('account')->group(function () {
        Route::get('/my-bookings', [BookingController::class, 'myBookings']);
        Route::post('/vehicle-bookings', [BookingController::class, 'storeVehicle']);
        Route::post('/tour-bookings', [BookingController::class, 'storeTour']);
        Route::patch('/vehicle-bookings/{booking}/cancel', [BookingController::class, 'cancelVehicleBooking']);
        Route::patch('/tour-bookings/{booking}/cancel', [BookingController::class, 'cancelTourBooking']);
        Route::post('/reviews', [ReviewController::class, 'store']);
        Route::post('/profile', [ProfileController::class, 'update']);
        Route::post('/profile/password', [ProfileController::class, 'password']);
    });

    // Admin area
    Route::prefix('admin')->middleware('admin')->group(function () {
        Route::get('/dashboard', [AdminController::class, 'dashboard']);
        Route::patch('/vehicle-bookings/{booking}/status', [AdminController::class, 'updateVehicleBookingStatus']);
        Route::patch('/tour-bookings/{booking}/status', [AdminController::class, 'updateTourBookingStatus']);
        Route::post('/vehicle-bookings/{booking}/inspection', [AdminController::class, 'storeVehicleInspection']);
        Route::patch('/bookings/{type}/{bookingId}/payment-status', [AdminController::class, 'updatePaymentStatus'])
            ->whereIn('type', ['vehicle', 'tour']);
        Route::post('/payments/{payment}/cash-report', [PaymentController::class, 'reportCashPayment']);
        Route::get('/payments/{payment}/receipt', [PaymentController::class, 'adminReceipt']);
        Route::get('/bookings/{type}/{booking}/{attachment}', [AdminController::class, 'downloadBookingAttachment'])
            ->whereIn('type', ['vehicle', 'tour'])
            ->whereIn('attachment', ['license', 'payment-proof']);
        Route::middleware('super')->group(function () {
            Route::patch('/reviews/{review}/status', [AdminController::class, 'updateReviewStatus']);
            Route::patch('/payments/{payment}/verify', [PaymentController::class, 'verify']);
            Route::patch('/payments/{payment}/reject', [PaymentController::class, 'reject']);
            Route::delete('/users/{user}', [AdminController::class, 'destroyUser']);
            Route::post('/admins', [AdminController::class, 'storeAdmin']);
            Route::delete('/admins/{admin}', [AdminController::class, 'destroyAdmin']);
            Route::patch('/admins/{admin}/role', [AdminController::class, 'updateAdminRole']);
            Route::post('/vehicles', [AdminController::class, 'storeVehicle']);
            Route::patch('/vehicles/{vehicle}/status', [AdminController::class, 'updateVehicleStatus']);
            Route::delete('/vehicles/{vehicle}', [AdminController::class, 'destroyVehicle']);
        });
    });
});
