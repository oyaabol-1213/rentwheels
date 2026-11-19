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
                if ($tableName === 'vehicle_bookings' && ! Schema::hasColumn($tableName, 'license_image_path')) {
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

        $this->preserveRowsWhenAccountsAreDeleted('vehicle_bookings');
        $this->preserveRowsWhenAccountsAreDeleted('reviews');
    }

    public function down(): void
    {
        foreach (['vehicle_bookings', 'tour_bookings'] as $tableName) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            $columns = array_values(array_filter(
                ['license_image_path', 'payment_proof_path', 'payment_status'],
                fn (string $column) => Schema::hasColumn($tableName, $column)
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

    private function preserveRowsWhenAccountsAreDeleted(string $tableName): void
    {
        if (! Schema::hasTable($tableName) || ! Schema::hasColumn($tableName, 'user_id')) {
            return;
        }

        $foreignKeys = collect(Schema::getForeignKeys($tableName))
            ->filter(fn (array $foreignKey) => $foreignKey['columns'] === ['user_id']
                && $foreignKey['foreign_table'] === 'users');

        foreach ($foreignKeys as $foreignKey) {
            Schema::table($tableName, fn (Blueprint $table) => $table->dropForeign($foreignKey['name']));
        }

        Schema::table($tableName, function (Blueprint $table) {
            $table->integer('user_id')->nullable()->change();
        });

        if ($foreignKeys->isNotEmpty()) {
            Schema::table($tableName, function (Blueprint $table) {
                $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();
            });
        }
    }
};
