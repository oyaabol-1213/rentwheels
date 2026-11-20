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
        // 2026_11_18_000003_normalize_admin_staff_roles
        // 2026_11_18_000003_normalize_admin_staff_roles
    }
};
