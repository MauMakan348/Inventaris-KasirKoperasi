<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Enums\StockMovementType;
use App\Models\Item;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class HorseItemSeeder extends Seeder
{
    /**
     * Seed the demo items and their opening stock ledger.
     */
    public function run(): void
    {
        $admin = User::query()
            ->where('role', Role::Admin)
            ->orderBy('id')
            ->firstOrFail();

        $items = [
            ['KDK-001', 'Rumput Gajah Segar (ikat)', 15000, 60],
            ['KDK-002', 'Konsentrat Pelet Kuda 1 kg', 14000, 80],
            ['KDK-003', 'Dedak Padi 1 kg', 6000, 100],
            ['KDK-004', 'Garam Mineral Kuda (batu jilat)', 28000, 30],
            ['KDK-005', 'Vitamin dan Suplemen Kuda 500 ml', 95000, 20],
            ['KDK-006', 'Tapal Kuda (sepasang)', 85000, 25],
            ['KDK-007', 'Tali Kekang (halter)', 120000, 15],
            ['KDK-008', 'Pelana Berkuda', 1450000, 6],
            ['KDK-009', 'Sikat Perawatan Kuda', 35000, 40],
            ['KDK-010', 'Alas Pelana (saddle pad)', 175000, 12],
        ];

        DB::transaction(function () use ($items, $admin): void {
            foreach ($items as [$sku, $name, $price, $stock]) {
                $item = new Item;
                $item->sku = $sku;
                $item->name = $name;
                $item->price = $price;
                $item->stock = $stock;
                $item->save();

                $movement = new StockMovement([
                    'item_id' => $item->id,
                    'user_id' => $admin->id,
                    'order_id' => null,
                    'type' => StockMovementType::Restock,
                    'quantity_change' => $stock,
                    'stock_before' => 0,
                    'stock_after' => $stock,
                    'note' => 'Stok awal',
                ]);
                $movement->created_at = now();
                $movement->save();
            }
        });
    }
}
