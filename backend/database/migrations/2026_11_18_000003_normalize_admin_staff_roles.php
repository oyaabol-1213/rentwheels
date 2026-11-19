<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('admin_accounts') && Schema::hasColumn('admin_accounts', 'role')) {
            DB::table('admin_accounts')->where('role', 'super_admin')->update(['role' => 'admin']);
            DB::table('admin_accounts')->whereNotIn('role', ['admin', 'staff'])->update(['role' => 'staff']);
        }
    }

    public function down(): void
    {
        // Admin accounts intentionally remain Admin when rolling back; restoring a removed
        // Super Admin designation would grant the legacy privilege unexpectedly.
    }
};
