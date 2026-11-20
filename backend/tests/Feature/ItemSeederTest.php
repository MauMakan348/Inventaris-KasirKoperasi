<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Item;
use App\Models\StockMovement;
use App\Models\User;
use Database\Seeders\HorseItemSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class ItemSeederTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function database_seeder_creates_only_demo_accounts(): void
    {
        $this->seed();

        $this->assertDatabaseCount('users', 5);
        $this->assertSame(0, Item::query()->count());
        $this->assertSame(0, StockMovement::query()->count());
    }

    #[Test]
    public function horse_item_seeder_creates_ten_items_and_opening_ledger(): void
    {
        $this->seed();
        $this->seed(HorseItemSeeder::class);

        $admin = User::query()->where('role', Role::Admin)->sole();

        $this->assertSame(10, Item::query()->count());
        $this->assertSame([
            'KDK-001', 'KDK-002', 'KDK-003', 'KDK-004', 'KDK-005',
            'KDK-006', 'KDK-007', 'KDK-008', 'KDK-009', 'KDK-010',
        ], Item::query()->orderBy('id')->pluck('sku')->all());

        foreach (Item::query()->get() as $item) {
            $this->assertDatabaseHas('stock_movements', [
                'item_id' => $item->id,
                'user_id' => $admin->id,
                'order_id' => null,
                'type' => 'RESTOCK',
                'quantity_change' => $item->stock,
                'stock_before' => 0,
                'stock_after' => $item->stock,
                'note' => 'Stok awal',
            ]);
        }

        $this->assertDatabaseCount('stock_movements', 10);
        $this->assertStockLedgerConsistent();
    }
}
