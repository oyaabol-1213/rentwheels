<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['vehicle_bookings', 'tour_bookings'] as $tableName) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            Schema::table($tableName, function (Blueprint $table) use ($tableName) {
                if (! Schema::hasColumn($tableName, 'license_image_path') && $tableName === 'vehicle_bookings') {
                    $table->string('license_image_path')->nullable();
                }
                if (! Schema::hasColumn($tableName, 'payment_proof_path')) {
                    $table->string('payment_proof_path')->nullable();
                }
                if (! Schema::hasColumn($tableName, 'payment_status')) {
                    $table->string('payment_status', 30)->default('Unpaid');
                }
            });
        }

        if (Schema::hasTable('reviews') && ! Schema::hasColumn('reviews', 'status')) {
            Schema::table('reviews', function (Blueprint $table) {
                $table->string('status', 30)->default('Pending');
            });
            DB::table('reviews')->update(['status' => 'Approved']);
        }

        if (! Schema::hasTable('admin_audit_logs')) {
            Schema::create('admin_audit_logs', function (Blueprint $table) {
                $table->id();
                $table->string('actor_type', 30);
                $table->unsignedBigInteger('actor_id')->nullable();
                $table->string('action', 100);
                $table->string('entity_type', 50);
                $table->string('entity_id', 100)->nullable();
                $table->json('details')->nullable();
                $table->timestamp('created_at')->useCurrent();
                $table->index(['entity_type', 'created_at']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_audit_logs');

        foreach (['vehicle_bookings', 'tour_bookings'] as $tableName) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            $columns = array_values(array_filter(
                ['license_image_path', 'payment_proof_path', 'payment_status'],
                fn ($column) => Schema::hasColumn($tableName, $column)
                    && ($column !== 'license_image_path' || $tableName === 'vehicle_bookings')
            ));

            if ($columns) {
                Schema::table($tableName, fn (Blueprint $table) => $table->dropColumn($columns));
            }
        }

        if (Schema::hasTable('reviews') && Schema::hasColumn('reviews', 'status')) {
            Schema::table('reviews', fn (Blueprint $table) => $table->dropColumn('status'));
        }
    }
};
