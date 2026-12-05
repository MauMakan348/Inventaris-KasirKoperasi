<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('items', function (Blueprint $table) {
            $table->softDeletes();
        });

        Schema::table('items', function (Blueprint $table) {
            $table->dropUnique('items_sku_unique');
        });

        // Archived rows keep their SKU, but a new active item may reuse it.
        DB::statement(
            'CREATE UNIQUE INDEX items_sku_active_unique ON items (sku) WHERE deleted_at IS NULL'
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $hasDuplicateSkus = DB::table('items')
            ->select('sku')
            ->groupBy('sku')
            ->havingRaw('COUNT(*) > 1')
            ->exists();

        if ($hasDuplicateSkus) {
            throw new RuntimeException(
                'Rollback tidak dapat dilakukan karena barang aktif dan terarsip memiliki SKU yang sama.',
            );
        }

        DB::statement('DROP INDEX IF EXISTS items_sku_active_unique');

        Schema::table('items', function (Blueprint $table) {
            $table->dropSoftDeletes();
            $table->unique('sku');
        });
    }
};
