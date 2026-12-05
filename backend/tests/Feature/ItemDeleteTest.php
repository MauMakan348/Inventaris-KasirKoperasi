<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Item;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class ItemDeleteTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
    }

    #[Test]
    public function admin_archives_a_zero_stock_item_and_removes_its_image(): void
    {
        $item = Item::factory()->withStock(0)->create(['sku' => 'SKU-DEL-1']);
        $item->image_path = 'items/lama.png';
        $item->save();
        Storage::disk('public')->put('items/lama.png', 'gambar');

        Sanctum::actingAs($this->admin());

        $this->deleteJson('/api/items/'.$item->id)
            ->assertOk()
            ->assertJsonPath('data.message', 'Barang berhasil dihapus.');

        $this->assertSoftDeleted('items', ['id' => $item->id]);
        $this->assertDatabaseHas('items', ['id' => $item->id, 'image_path' => null]);
        Storage::disk('public')->assertMissing('items/lama.png');
        $this->getJson('/api/items')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/items/'.$item->id)->assertNotFound();
    }

    #[Test]
    public function item_with_stock_is_rejected_with_item_has_stock(): void
    {
        $item = Item::factory()->withStock(3)->create();

        Sanctum::actingAs($this->admin());

        $this->deleteJson('/api/items/'.$item->id)
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'ITEM_HAS_STOCK')
            ->assertJsonPath('error.details.stock', 3);

        $this->assertNotSoftDeleted('items', ['id' => $item->id]);
        $this->getJson('/api/items/'.$item->id)->assertOk();
    }

    #[Test]
    public function archived_item_is_hidden_from_item_and_stock_endpoints(): void
    {
        $item = Item::factory()->withStock(0)->create();
        $item->delete();

        Sanctum::actingAs($this->admin());

        $this->getJson('/api/items')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/items/'.$item->id)->assertNotFound();
        $this->postJson('/api/items/'.$item->id.'/restock', ['quantity' => 1])
            ->assertNotFound();
        $this->postJson('/api/items/'.$item->id.'/stock-opname', ['actual_stock' => 1])
            ->assertNotFound();
        $this->getJson('/api/items/'.$item->id.'/movements')->assertNotFound();
    }

    #[Test]
    public function checkout_with_archived_item_returns_not_found_without_changes(): void
    {
        $item = Item::factory()->withStock(0)->create();
        $item->delete();

        Sanctum::actingAs(User::factory()->create(['role' => Role::Member]));

        $this->postJson('/api/orders', [
            'payment_method' => 'TRANSFER',
            'items' => [['item_id' => $item->id, 'quantity' => 1]],
        ])->assertNotFound()->assertJsonPath('error.code', 'NOT_FOUND');

        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('order_items', 0);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    #[Test]
    public function receipt_history_and_report_keep_an_archived_item(): void
    {
        $member = User::factory()->create(['role' => Role::Member]);
        $item = Item::factory()->withStock(1)->create([
            'sku' => 'SKU-RIWAYAT',
            'name' => 'Barang Riwayat',
            'price' => 5000,
        ]);

        Sanctum::actingAs($member);
        $order = $this->postJson('/api/orders', [
            'payment_method' => 'TRANSFER',
            'items' => [['item_id' => $item->id, 'quantity' => 1]],
        ])->assertCreated()->json('data');

        $movementsBefore = DB::table('stock_movements')
            ->where('item_id', $item->id)
            ->orderBy('id')
            ->pluck('quantity_change')
            ->all();

        Sanctum::actingAs($this->admin());
        $this->deleteJson('/api/items/'.$item->id)->assertOk();

        Sanctum::actingAs($member);
        $this->getJson('/api/orders/'.$order['id'])
            ->assertOk()
            ->assertJsonPath('data.items.0.item_name', 'Barang Riwayat')
            ->assertJsonPath('data.items.0.quantity', 1);

        $this->getJson('/api/orders')
            ->assertOk()
            ->assertJsonPath('data.0.id', $order['id']);

        Sanctum::actingAs($this->admin());
        $today = now()->timezone(config('app.business_timezone'))->toDateString();

        $this->getJson('/api/reports/sales?from='.$today.'&to='.$today)
            ->assertOk()
            ->assertJsonPath('data.top_items.0.item_id', $item->id)
            ->assertJsonPath('data.top_items.0.item_name', 'Barang Riwayat')
            ->assertJsonPath('data.top_items.0.quantity_sold', 1);

        $this->assertSame(
            $movementsBefore,
            DB::table('stock_movements')
                ->where('item_id', $item->id)
                ->orderBy('id')
                ->pluck('quantity_change')
                ->all(),
        );
    }

    #[Test]
    public function sku_can_be_reused_after_archiving(): void
    {
        $item = Item::factory()->withStock(0)->create(['sku' => 'SKU-REUSE']);

        Sanctum::actingAs($this->admin());
        $this->deleteJson('/api/items/'.$item->id)->assertOk();

        $this->postJson('/api/items', [
            'sku' => 'SKU-REUSE',
            'name' => 'Barang Baru',
            'price' => 10000,
            'stock' => 0,
        ])->assertCreated()->assertJsonPath('data.sku', 'SKU-REUSE');

        $this->assertDatabaseCount('items', 2);
    }

    #[Test]
    public function delete_endpoint_requires_admin_and_returns_not_found_twice(): void
    {
        $item = Item::factory()->withStock(0)->create();

        $this->deleteJson('/api/items/'.$item->id)->assertUnauthorized();

        foreach ([Role::Cashier, Role::Member] as $role) {
            Sanctum::actingAs(User::factory()->create(['role' => $role]));
            $this->deleteJson('/api/items/'.$item->id)->assertForbidden();
        }

        Sanctum::actingAs($this->admin());
        $this->deleteJson('/api/items/'.$item->id)->assertOk();
        $this->deleteJson('/api/items/'.$item->id)->assertNotFound();
        $this->deleteJson('/api/items/999999')->assertNotFound();
    }

    private function admin(): User
    {
        return User::factory()->create(['role' => Role::Admin]);
    }
}
