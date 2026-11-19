<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('booking_payments')) {
            Schema::create('booking_payments', function (Blueprint $table) {
                $table->id();
                $table->string('booking_type', 20);
                $table->unsignedBigInteger('booking_id');
                $table->string('booking_reference', 40)->unique();
                $table->string('transaction_reference', 50)->nullable()->unique();
                $table->string('payment_method', 30)->default('GCash');
                $table->decimal('total_amount', 12, 2);
                $table->decimal('deposit_amount', 12, 2);
                $table->decimal('amount_due', 12, 2);
                $table->decimal('amount_paid', 12, 2)->default(0);
                $table->decimal('submitted_amount', 12, 2)->nullable();
                $table->string('gcash_reference', 100)->nullable();
                $table->string('receipt_path')->nullable();
                $table->date('payment_date')->nullable();
                $table->string('status', 30)->default('Unpaid');
                $table->text('rejection_reason')->nullable();
                $table->unsignedBigInteger('verified_by')->nullable();
                $table->string('guest_token_hash', 64)->nullable();
                $table->timestamp('submitted_at')->nullable();
                $table->timestamp('verified_at')->nullable();
                $table->timestamps();
                $table->unique(['booking_type', 'booking_id']);
                $table->index(['status', 'created_at']);
            });
        }

        if (! Schema::hasTable('booking_payment_events')) {
            Schema::create('booking_payment_events', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('booking_payment_id');
                $table->string('transaction_reference', 50);
                $table->string('action', 30);
                $table->decimal('amount', 12, 2)->nullable();
                $table->string('gcash_reference', 100)->nullable();
                $table->string('receipt_path')->nullable();
                $table->date('payment_date')->nullable();
                $table->string('actor_type', 30);
                $table->unsignedBigInteger('actor_id')->nullable();
                $table->text('reason')->nullable();
                $table->timestamp('created_at')->useCurrent();
                $table->foreign('booking_payment_id')->references('id')->on('booking_payments')->cascadeOnDelete();
                $table->index(['booking_payment_id', 'created_at']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('booking_payment_events');
        Schema::dropIfExists('booking_payments');
    }
};
