<?php

namespace App\Repositories;

use App\Models\IdempotencyKey;

class IdempotencyRepository
{
    /**
     * Claim a key, waiting for a concurrent claimant to finish if needed.
     */
    public function claim(int $userId, string $key, string $requestHash): bool
    {
        return IdempotencyKey::query()->insertOrIgnore([
            'user_id' => $userId,
            'key' => $key,
            'request_hash' => $requestHash,
            'created_at' => now(),
        ]) === 1;
    }

    /**
     * Find a key and load the original order in replay shape.
     */
    public function find(int $userId, string $key): ?IdempotencyKey
    {
        return IdempotencyKey::query()
            ->with(['order.user:id,name', 'order.orderItems'])
            ->where('user_id', $userId)
            ->where('key', $key)
            ->first();
    }

    /**
     * Attach the committed order to a claimed key.
     */
    public function attachOrder(int $userId, string $key, int $orderId): void
    {
        IdempotencyKey::query()
            ->where('user_id', $userId)
            ->where('key', $key)
            ->update(['order_id' => $orderId]);
    }
}
