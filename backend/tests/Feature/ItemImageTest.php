<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Item;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class ItemImageTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
    }

    #[Test]
    public function admin_can_upload_a_png_image_with_a_random_name(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $item = Item::factory()->create();

        $response = $this->post('/api/items/'.$item->id.'/image', [
            'image' => $this->imageFile('sample.png', 'nama-asli.png'),
        ], ['Accept' => 'application/json']);

        $response->assertOk()
            ->assertJsonPath('data.id', $item->id);

        $imageUrl = $response->json('data.image_url');

        $this->assertIsString($imageUrl);
        $this->assertStringStartsWith('/storage/items/', $imageUrl);
        $this->assertStringEndsWith('.png', $imageUrl);
        $this->assertStringNotContainsString('nama-asli', $imageUrl);

        $path = substr($imageUrl, strlen('/storage/'));

        Storage::disk('public')->assertExists($path);
        $this->assertDatabaseHas('items', ['id' => $item->id, 'image_path' => $path]);
    }

    #[Test]
    public function admin_can_upload_jpeg_and_webp_images(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $item = Item::factory()->create();

        foreach (['sample.jpg' => '.jpg', 'sample.webp' => '.webp'] as $fixture => $extension) {
            $response = $this->post('/api/items/'.$item->id.'/image', [
                'image' => $this->imageFile($fixture),
            ], ['Accept' => 'application/json']);

            $response->assertOk();

            $imageUrl = $response->json('data.image_url');

            $this->assertStringEndsWith($extension, $imageUrl);
            Storage::disk('public')->assertExists(substr($imageUrl, strlen('/storage/')));
        }
    }

    #[Test]
    public function item_list_and_detail_expose_image_url(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $item = Item::factory()->create(['name' => 'Barang Bergambar']);

        $this->assertNull($this->getJson('/api/items/'.$item->id)->json('data.image_url'));

        $this->post('/api/items/'.$item->id.'/image', [
            'image' => $this->imageFile('sample.png'),
        ], ['Accept' => 'application/json'])->assertOk();

        $this->getJson('/api/items')
            ->assertOk()
            ->assertJsonPath('data.0.image_url', fn ($value) => is_string($value) && str_starts_with($value, '/storage/items/'));

        $this->getJson('/api/items/'.$item->id)
            ->assertOk()
            ->assertJsonPath('data.image_url', fn ($value) => is_string($value) && str_starts_with($value, '/storage/items/'));
    }

    #[Test]
    public function replacing_an_image_deletes_the_previous_file(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $item = Item::factory()->create();

        $first = $this->post('/api/items/'.$item->id.'/image', [
            'image' => $this->imageFile('sample.png'),
        ], ['Accept' => 'application/json'])->json('data.image_url');

        $second = $this->post('/api/items/'.$item->id.'/image', [
            'image' => $this->imageFile('sample.jpg'),
        ], ['Accept' => 'application/json'])->json('data.image_url');

        $this->assertNotSame($first, $second);

        Storage::disk('public')->assertMissing(substr($first, strlen('/storage/')));
        Storage::disk('public')->assertExists(substr($second, strlen('/storage/')));
        $this->assertDatabaseHas('items', [
            'id' => $item->id,
            'image_path' => substr($second, strlen('/storage/')),
        ]);
    }

    #[Test]
    public function deleting_an_image_removes_the_file_and_clears_the_path(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $item = Item::factory()->create();

        $imageUrl = $this->post('/api/items/'.$item->id.'/image', [
            'image' => $this->imageFile('sample.png'),
        ], ['Accept' => 'application/json'])->json('data.image_url');

        $this->deleteJson('/api/items/'.$item->id.'/image')
            ->assertOk()
            ->assertJsonPath('data.image_url', null);

        Storage::disk('public')->assertMissing(substr($imageUrl, strlen('/storage/')));
        $this->assertDatabaseHas('items', ['id' => $item->id, 'image_path' => null]);
    }

    #[Test]
    public function deleting_when_no_image_exists_is_safe(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $item = Item::factory()->create();

        $this->deleteJson('/api/items/'.$item->id.'/image')
            ->assertOk()
            ->assertJsonPath('data.image_url', null);
    }

    #[Test]
    public function upload_rejects_an_unsupported_type(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $item = Item::factory()->create();

        $this->post('/api/items/'.$item->id.'/image', [
            'image' => UploadedFile::fake()->createWithContent('dokumen.pdf', "%PDF-1.4\n%%EOF"),
        ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'VALIDATION_ERROR')
            ->assertJsonPath('error.details.image.0', 'Gambar harus berformat jpg, jpeg, png, atau webp.');

        $this->assertDatabaseHas('items', ['id' => $item->id, 'image_path' => null]);
    }

    #[Test]
    public function upload_rejects_svg_even_with_an_image_extension(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $item = Item::factory()->create();
        $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>';
        $path = tempnam(sys_get_temp_dir(), 'item-svg-');
        file_put_contents($path, $svg);

        try {
            // The second file pretends to be a PNG; content detection must win.
            foreach ([['gambar.svg', 'image/svg+xml'], ['gambar.png', 'image/png']] as [$name, $mime]) {
                $this->post('/api/items/'.$item->id.'/image', [
                    'image' => new UploadedFile($path, $name, $mime, null, true),
                ], ['Accept' => 'application/json'])
                    ->assertUnprocessable()
                    ->assertJsonPath('error.code', 'VALIDATION_ERROR');
            }
        } finally {
            @unlink($path);
        }

        $this->assertDatabaseHas('items', ['id' => $item->id, 'image_path' => null]);
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    #[Test]
    public function upload_rejects_files_larger_than_two_megabytes(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $item = Item::factory()->create();
        $path = tempnam(sys_get_temp_dir(), 'item-image-');
        file_put_contents($path, file_get_contents(base_path('tests/Fixtures/images/sample.png')).str_repeat("\0", 3 * 1024 * 1024));

        try {
            $file = new UploadedFile($path, 'besar.png', null, null, true);

            $this->post('/api/items/'.$item->id.'/image', ['image' => $file], ['Accept' => 'application/json'])
                ->assertUnprocessable()
                ->assertJsonPath('error.code', 'VALIDATION_ERROR')
                ->assertJsonPath('error.details.image.0', 'Ukuran gambar maksimal 2 MB.');
        } finally {
            @unlink($path);
        }

        $this->assertDatabaseHas('items', ['id' => $item->id, 'image_path' => null]);
    }

    #[Test]
    public function upload_requires_a_file(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $item = Item::factory()->create();

        $this->post('/api/items/'.$item->id.'/image', [], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonPath('error.details.image.0', 'Gambar wajib diunggah.');
    }

    #[Test]
    public function image_endpoints_require_admin_role(): void
    {
        $item = Item::factory()->create();

        $this->post('/api/items/'.$item->id.'/image', ['image' => $this->imageFile()], ['Accept' => 'application/json'])
            ->assertUnauthorized();

        $this->deleteJson('/api/items/'.$item->id.'/image')->assertUnauthorized();

        foreach ([Role::Cashier, Role::Member] as $role) {
            Sanctum::actingAs(User::factory()->create(['role' => $role]));

            $this->post('/api/items/'.$item->id.'/image', ['image' => $this->imageFile()], ['Accept' => 'application/json'])
                ->assertForbidden();

            $this->deleteJson('/api/items/'.$item->id.'/image')->assertForbidden();
        }
    }

    #[Test]
    public function image_endpoints_return_not_found_for_unknown_item(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => Role::Admin]));

        $this->post('/api/items/999999/image', ['image' => $this->imageFile()], ['Accept' => 'application/json'])
            ->assertNotFound()
            ->assertJsonPath('error.code', 'NOT_FOUND');

        $this->deleteJson('/api/items/999999/image')
            ->assertNotFound()
            ->assertJsonPath('error.code', 'NOT_FOUND');
    }

    private function imageFile(string $fixture = 'sample.png', ?string $name = null): UploadedFile
    {
        return new UploadedFile(
            base_path('tests/Fixtures/images/'.$fixture),
            $name ?? $fixture,
            null,
            null,
            true,
        );
    }
}
