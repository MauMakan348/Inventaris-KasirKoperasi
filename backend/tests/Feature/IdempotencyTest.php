<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\IdempotencyKey;
use App\Models\Item;
use App\Models\Order;
use App\Models\StockMovement;
use App\Models\User;
use App\Repositories\StockMovementRepository;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\TestCase;

class IdempotencyTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $cashier;

    private User $member;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => Role::Admin]);
        $this->cashier = User::factory()->create(['role' => Role::Cashier]);
        $this->member = User::factory()->create(['role' => Role::Member]);
    }

    #[Test]
    public function checkout_without_key_keeps_legacy_behavior(): void
    {
        $item = $this->item('SKU-NOKEY', 'Tanpa Key', 5000, 5);

        Sanctum::actingAs($this->cashier);

        $this->postJson('/api/orders', $this->cashPayload($item->id, 1, 5000))
            ->assertCreated();

        $this->assertDatabaseCount('idempotency_keys', 0);
        $this->assertStockLedgerConsistent();
    }

    #[Test]
    public function identical_key_replays_the_original_order_once(): void
    {
        $item = $this->item('SKU-REPLAY', 'Replay', 5000, 5);
        $key = 'idem-replay-123456';
        $payload = $this->cashPayload($item->id, 2, 10000);

        Sanctum::actingAs($this->cashier);

        $first = $this->withHeader('Idempotency-Key', $key)
            ->postJson('/api/orders', $payload)
            ->assertCreated()
            ->assertHeaderMissing('Idempotent-Replayed');

        $second = $this->withHeader('Idempotency-Key', $key)
            ->postJson('/api/orders', $payload)
            ->assertCreated()
            ->assertHeader('Idempotent-Replayed', 'true');

        $this->assertSame($first->json(), $second->json());
        $this->assertSame($first->json('data.id'), $second->json('data.id'));
        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseCount('order_items', 1);
        $this->assertDatabaseCount('stock_movements', 2);
        $this->assertDatabaseCount('idempotency_keys', 1);
        $this->assertDatabaseHas('items', ['id' => $item->id, 'stock' => 3]);
        $this->assertStockLedgerConsistent();
    }

    #[Test]
    public function same_key_with_different_payload_is_rejected_without_changes(): void
    {
        $itemA = $this->item('SKU-MISMATCH-A', 'Mismatch A', 5000, 10);
        $itemB = $this->item('SKU-MISMATCH-B', 'Mismatch B', 3000, 10);
        $key = 'idem-mismatch-123';

        Sanctum::actingAs($this->cashier);

        $this->withHeader('Idempotency-Key', $key)
            ->postJson('/api/orders', $this->cashPayload($itemA->id, 1, 5000))
            ->assertCreated();

        $before = $this->snapshotState();
        $payloads = [
            $this->cashPayload($itemA->id, 2, 10000),
            $this->cashPayload($itemB->id, 1, 3000),
            ['payment_method' => 'TRANSFER', 'items' => [['item_id' => $itemA->id, 'quantity' => 1]]],
            $this->cashPayload($itemA->id, 1, 6000),
        ];

        foreach ($payloads as $payload) {
            $this->withHeader('Idempotency-Key', $key)
                ->postJson('/api/orders', $payload)
                ->assertUnprocessable()
                ->assertJsonPath('error.code', 'IDEMPOTENCY_KEY_MISMATCH');
        }

        $this->assertSame($before, $this->snapshotState());
        $this->assertStockLedgerConsistent();
    }

    #[Test]
    public function different_users_may_reuse_the_same_key(): void
    {
        $item = $this->item('SKU-USERS', 'Pengguna Berbeda', 5000, 5);
        $key = 'idem-users-123456';
        $payload = ['payment_method' => 'TRANSFER', 'items' => [['item_id' => $item->id, 'quantity' => 1]]];

        Sanctum::actingAs($this->cashier);
        $first = $this->withHeader('Idempotency-Key', $key)->postJson('/api/orders', $payload)->assertCreated();

        Sanctum::actingAs($this->member);
        $second = $this->withHeader('Idempotency-Key', $key)->postJson('/api/orders', $payload)->assertCreated();

        $this->assertNotSame($first->json('data.id'), $second->json('data.id'));
        $this->assertDatabaseCount('idempotency_keys', 2);
        $this->assertDatabaseCount('orders', 2);
        $this->assertDatabaseHas('items', ['id' => $item->id, 'stock' => 3]);
        $this->assertStockLedgerConsistent();
    }

    #[Test]
    public function failed_checkout_does_not_save_key_and_can_retry_after_restock(): void
    {
        $item = $this->item('SKU-RETRY', 'Retry Stok', 5000, 0);
        $key = 'idem-retry-123456';
        $payload = ['payment_method' => 'TRANSFER', 'items' => [['item_id' => $item->id, 'quantity' => 1]]];

        Sanctum::actingAs($this->member);

        $this->withHeader('Idempotency-Key', $key)
            ->postJson('/api/orders', $payload)
            ->assertConflict();

        $this->assertDatabaseCount('idempotency_keys', 0);

        Sanctum::actingAs($this->admin);
        $item->stock = 1;
        $item->save();
        StockMovement::query()->create([
            'item_id' => $item->id,
            'user_id' => $this->admin->id,
            'order_id' => null,
            'type' => 'RESTOCK',
            'quantity_change' => 1,
            'stock_before' => 0,
            'stock_after' => 1,
            'note' => 'Restock uji retry',
        ]);

        Sanctum::actingAs($this->member);
        $this->withHeader('Idempotency-Key', $key)
            ->postJson('/api/orders', $payload)
            ->assertCreated()
            ->assertHeaderMissing('Idempotent-Replayed');

        $this->assertDatabaseCount('idempotency_keys', 1);
        $this->assertDatabaseHas('items', ['id' => $item->id, 'stock' => 0]);
        $this->assertStockLedgerConsistent();
    }

    #[Test]
    public function failed_transaction_rolls_back_key_and_all_checkout_changes(): void
    {
        $itemA = $this->item('SKU-ROLLBACK-IDEM-A', 'Rollback A', 5000, 5);
        $itemB = $this->item('SKU-ROLLBACK-IDEM-B', 'Rollback B', 5000, 5);
        $before = $this->snapshotState();
        $this->bindFailingMovementRepository(failOnCall: 2);

        Sanctum::actingAs($this->cashier);

        $this->withHeader('Idempotency-Key', 'idem-rollback-123')
            ->postJson('/api/orders', $this->cashPayload($itemA->id, 1, 10000, $itemB->id))
            ->assertInternalServerError();

        $this->assertSame($before, $this->snapshotState());
        $this->assertDatabaseCount('idempotency_keys', 0);
        $this->assertStockLedgerConsistent();

        $this->app->bind(StockMovementRepository::class, fn () => new StockMovementRepository);

        $this->withHeader('Idempotency-Key', 'idem-rollback-123')
            ->postJson('/api/orders', $this->cashPayload($itemA->id, 1, 10000, $itemB->id))
            ->assertCreated();

        $this->assertDatabaseCount('idempotency_keys', 1);
        $this->assertStockLedgerConsistent();
    }

    #[Test]
    public function canonical_fingerprint_replays_reordered_and_duplicate_lines(): void
    {
        $itemA = $this->item('SKU-CANON-A', 'Kanon A', 5000, 10);
        $itemB = $this->item('SKU-CANON-B', 'Kanon B', 3000, 10);
        $key = 'idem-canonical-123';

        Sanctum::actingAs($this->cashier);

        $first = $this->withHeader('Idempotency-Key', $key)
            ->postJson('/api/orders', $this->cashPayload($itemA->id, 2, 13000, $itemB->id, 1))
            ->assertCreated();
        $second = $this->withHeader('Idempotency-Key', $key)
            ->postJson('/api/orders', $this->cashPayload($itemA->id, 2, 13000, $itemB->id, 1, true))
            ->assertCreated()
            ->assertHeader('Idempotent-Replayed', 'true');
        $third = $this->withHeader('Idempotency-Key', $key)
            ->postJson('/api/orders', [
                'payment_method' => 'CASH',
                'amount_paid' => 13000,
                'items' => [
                    ['item_id' => $itemB->id, 'quantity' => 1],
                    ['item_id' => $itemA->id, 'quantity' => 1],
                    ['item_id' => $itemA->id, 'quantity' => 1],
                ],
            ])
            ->assertCreated()
            ->assertHeader('Idempotent-Replayed', 'true');

        $this->assertSame($first->json('data.id'), $second->json('data.id'));
        $this->assertSame($first->json('data.id'), $third->json('data.id'));
        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseCount('stock_movements', 4);
        $this->assertStockLedgerConsistent();
    }

    #[Test]
    public function invalid_header_and_body_field_are_handled_correctly(): void
    {
        $item = $this->item('SKU-KEY-FORMAT', 'Format Key', 5000, 5);
        Sanctum::actingAs($this->cashier);

        $this->postJson('/api/orders', [
            ...$this->cashPayload($item->id, 1, 5000),
            'idempotency_key' => 'body-value-is-ignored',
        ])->assertCreated();

        foreach (['short', str_repeat('a', 65), 'invalid key 123456'] as $key) {
            $this->withHeader('Idempotency-Key', $key)
                ->postJson('/api/orders', $this->cashPayload($item->id, 1, 5000))
                ->assertUnprocessable()
                ->assertJsonPath('error.details.idempotency_key.0', fn ($message) => is_string($message));
        }

        $this->assertDatabaseCount('idempotency_keys', 0);
        $this->assertStockLedgerConsistent();
    }

    #[Test]
    public function database_constraints_protect_key_and_order_uniqueness(): void
    {
        $key = IdempotencyKey::query()->create([
            'user_id' => $this->cashier->id,
            'key' => 'idem-constraint-1',
            'request_hash' => str_repeat('a', 64),
        ]);

        $this->expectException(QueryException::class);
        DB::transaction(function () use ($key): void {
            DB::transaction(function () use ($key): void {
                IdempotencyKey::query()->create([
                    'user_id' => $key->user_id,
                    'key' => $key->key,
                    'request_hash' => str_repeat('b', 64),
                ]);
            });
        });
    }

    #[Test]
    public function database_constraint_protects_unique_order_attachment(): void
    {
        $order = Order::factory()->create(['user_id' => $this->cashier->id]);
        IdempotencyKey::query()->create([
            'user_id' => $this->cashier->id,
            'key' => 'idem-order-unique1',
            'request_hash' => str_repeat('a', 64),
            'order_id' => $order->id,
        ]);

        $this->expectException(QueryException::class);
        DB::transaction(function () use ($order): void {
            DB::transaction(function () use ($order): void {
                IdempotencyKey::query()->create([
                    'user_id' => $this->member->id,
                    'key' => 'idem-order-unique2',
                    'request_hash' => str_repeat('b', 64),
                    'order_id' => $order->id,
                ]);
            });
        });
    }

    #[Test]
    public function replay_uses_original_price_snapshot_after_price_change(): void
    {
        $item = $this->item('SKU-PRICE-REPLAY', 'Harga Replay', 5000, 5);
        $key = 'idem-price-123456';
        $payload = $this->cashPayload($item->id, 1, 5000);

        Sanctum::actingAs($this->cashier);
        $first = $this->withHeader('Idempotency-Key', $key)->postJson('/api/orders', $payload)->assertCreated();

        $item->price = 8000;
        $item->save();

        $second = $this->withHeader('Idempotency-Key', $key)
            ->postJson('/api/orders', $payload)
            ->assertCreated()
            ->assertHeader('Idempotent-Replayed', 'true');

        $this->assertSame($first->json(), $second->json());
        $this->assertSame(5000, $second->json('data.items.0.unit_price'));
        $this->assertDatabaseHas('items', ['id' => $item->id, 'stock' => 4, 'price' => 8000]);
        $this->assertStockLedgerConsistent();
    }

    private function item(string $sku, string $name, int $price, int $stock): Item
    {
        return $this->createItemWithLedger($this->admin, $sku, $name, $price, $stock);
    }

    private function cashPayload(
        int $itemId,
        int $quantity,
        int $amountPaid,
        ?int $secondItemId = null,
        int $secondQuantity = 1,
        bool $reversed = false,
    ): array {
        $items = [
            ['item_id' => $itemId, 'quantity' => $quantity],
        ];

        if ($secondItemId !== null) {
            $items[] = ['item_id' => $secondItemId, 'quantity' => $secondQuantity];
        }

        if ($reversed) {
            $items = array_reverse($items);
        }

        return [
            'payment_method' => 'CASH',
            'amount_paid' => $amountPaid,
            'items' => $items,
        ];
    }

    private function bindFailingMovementRepository(int $failOnCall): void
    {
        $this->app->bind(StockMovementRepository::class, fn () => new class($failOnCall) extends StockMovementRepository
        {
            private int $calls = 0;

            public function __construct(private readonly int $failOnCall) {}

            public function create(array $attributes): StockMovement
            {
                $this->calls++;

                if ($this->calls === $this->failOnCall) {
                    throw new RuntimeException('forced stock movement failure');
                }

                return parent::create($attributes);
            }
        });
    }
}
