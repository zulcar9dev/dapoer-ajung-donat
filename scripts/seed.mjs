import { createAdminClient, createClient } from "@insforge/sdk";

const URL = process.env.NEXT_PUBLIC_INSFORGE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY;
const API_KEY = process.env.INSFORGE_API_KEY;

const OWNER_EMAIL = process.env.SEED_OWNER_EMAIL ?? "ajung@dapoer.id";
const OWNER_PASSWORD = process.env.SEED_OWNER_PASSWORD;
const OWNER_NAME = "Ajung";
const STORE_NAME = process.env.SEED_STORE_NAME ?? "Dapoer Ajung";
const OPENING_STOCK = Number(process.env.SEED_OPENING_STOCK ?? 96);

if (!Number.isInteger(OPENING_STOCK) || OPENING_STOCK < 0) {
  throw new Error("SEED_OPENING_STOCK harus bilangan bulat 0 atau lebih.");
}

if (!URL || !ANON_KEY || !API_KEY) {
  throw new Error(
    "Env belum lengkap. Pastikan NEXT_PUBLIC_INSFORGE_URL, NEXT_PUBLIC_INSFORGE_ANON_KEY, dan INSFORGE_API_KEY ada di .env.local."
  );
}

if (!OWNER_PASSWORD || OWNER_PASSWORD.length < 8) {
  throw new Error(
    "SEED_OWNER_PASSWORD wajib diisi (minimal 8 karakter) di .env.local."
  );
}

const admin = createAdminClient({ baseUrl: URL, apiKey: API_KEY });

const CATALOG = [
  {
    key: "donat",
    name: "Donat",
    category: "Donat",
    type: "single",
    unit: "buah",
    price: 8000,
    description: "Donat siap jual. Harga sama untuk semua donat.",
    quantity: 0,
  },
  {
    key: "paket-4",
    name: "Paket 4",
    category: "Donat",
    type: "package",
    unit: "paket",
    price: 30000,
    description: "Empat donat dalam satu paket.",
    quantity: 4,
  },
  {
    key: "paket-6",
    name: "Paket 6",
    category: "Donat",
    type: "package",
    unit: "paket",
    price: 44000,
    description: "Enam donat untuk ngobrol sore.",
    quantity: 6,
  },
  {
    key: "paket-12",
    name: "Paket 12",
    category: "Donat",
    type: "package",
    unit: "paket",
    price: 84000,
    description: "Dua belas donat, cocok untuk acara kecil.",
    quantity: 12,
  },
  {
    key: "paket-24",
    name: "Paket Kantor 24",
    category: "Donat",
    type: "package",
    unit: "paket",
    price: 158000,
    description: "Dua puluh empat donat untuk rapat atau syukuran.",
    quantity: 24,
  },
];

function must(result, label) {
  if (result.error) {
    throw new Error(`${label}: ${result.error.message ?? result.error}`);
  }
  return result.data;
}

async function ensureUser() {
  const response = await fetch(`${URL}/api/auth/users`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      email: OWNER_EMAIL,
      password: OWNER_PASSWORD,
      name: OWNER_NAME,
      autoConfirm: true,
    }),
  });

  if (response.ok) {
    console.log(`Akun pemilik dibuat: ${OWNER_EMAIL}`);
    return;
  }

  // 400/409 biasanya berarti email sudah terdaftar. Cukup lanjut ke login.
  if (![400, 409, 422].includes(response.status)) {
    const body = await response.text();
    throw new Error(`Gagal membuat akun (${response.status}): ${body}`);
  }

  console.log(`Akun pemilik sudah ada: ${OWNER_EMAIL}`);
}

async function signInOwner() {
  const client = createClient({ baseUrl: URL, anonKey: ANON_KEY });
  const { data, error } = await client.auth.signInWithPassword({
    email: OWNER_EMAIL,
    password: OWNER_PASSWORD,
  });

  if (error || !data?.user?.id) {
    throw new Error(
      `Login pemilik gagal: ${error?.message ?? "user id tidak ditemukan"}. Periksa SEED_OWNER_PASSWORD.`
    );
  }

  return data.user.id;
}

async function ensureStore(userId) {
  const memberships = must(
    await admin.database
      .from("store_members")
      .select("store_id")
      .eq("user_id", userId),
    "Baca keanggotaan toko"
  );

  if (memberships?.length) {
    const storeId = memberships[0].store_id;
    const store = must(
      await admin.database.from("stores").select("id,name").eq("id", storeId).single(),
      "Baca toko"
    );
    console.log(`Toko sudah ada: ${store.name}`);
    return { storeId, created: false };
  }

  const stores = must(
    await admin.database
      .from("stores")
      .insert([{ name: STORE_NAME }])
      .select("id,name"),
    "Buat toko"
  );

  const store = stores[0];

  must(
    await admin.database
      .from("store_members")
      .insert([{ store_id: store.id, user_id: userId, role: "owner" }]),
    "Buat keanggotaan toko"
  );

  console.log(`Toko dibuat: ${store.name}`);
  return { storeId: store.id, created: true };
}

async function ensureCategory(storeId) {
  const existing = must(
    await admin.database
      .from("categories")
      .select("id,name")
      .eq("store_id", storeId)
      .ilike("name", "Donat"),
    "Baca kategori"
  );

  if (existing?.length) return existing[0].id;

  const created = must(
    await admin.database
      .from("categories")
      .insert([{ store_id: storeId, name: "Donat" }])
      .select("id"),
    "Buat kategori"
  );

  return created[0].id;
}

async function ensureProducts(storeId, categoryId) {
  const existing = must(
    await admin.database
      .from("products")
      .select("id,name,type,unit,price,description,active")
      .eq("store_id", storeId),
    "Baca produk"
  );

  const byName = new Map((existing ?? []).map((product) => [product.name, product]));
  const ids = {};

  // Produk satuan dulu agar paket bisa merujuknya.
  const single = CATALOG.find((item) => item.type === "single");
  let donat = byName.get(single.name);

  // Pertahankan ID Donat Polos yang sudah ada agar komposisi paket tetap terhubung.
  if (!donat) {
    const legacyDonat = byName.get("Donat Polos");
    if (legacyDonat) {
      must(
        await admin.database
          .from("products")
          .update({ name: single.name, description: single.description })
          .eq("id", legacyDonat.id)
          .eq("store_id", storeId),
        "Ubah nama produk donat"
      );
      donat = { ...legacyDonat, name: single.name };
      byName.delete("Donat Polos");
      byName.set(single.name, donat);
      console.log(`Nama produk diperbarui: ${single.name}`);
    }
  }

  if (!donat) {
    const created = must(
      await admin.database
        .from("products")
        .insert([
          {
            store_id: storeId,
            category_id: categoryId,
            name: single.name,
            type: single.type,
            unit: single.unit,
            price: single.price,
            description: single.description,
            active: true,
          },
        ])
        .select("id"),
      "Buat produk satuan"
    );
    donat = created[0];
    console.log(`Produk dibuat: ${single.name}`);
  } else {
    console.log(`Produk sudah ada: ${single.name}`);
  }

  ids[single.key] = donat.id;

  for (const item of CATALOG.filter((entry) => entry.type === "package")) {
    let product = byName.get(item.name);

    if (!product) {
      const created = must(
        await admin.database
          .from("products")
          .insert([
            {
              store_id: storeId,
              category_id: categoryId,
              name: item.name,
              type: item.type,
              unit: item.unit,
              price: item.price,
              description: item.description,
              active: true,
            },
          ])
          .select("id"),
        `Buat produk ${item.name}`
      );
      product = created[0];
      console.log(`Produk dibuat: ${item.name}`);
    }

    ids[item.key] = product.id;
  }

  // Pastikan komposisi paket sesuai katalog tanpa menduplikasi.
  for (const item of CATALOG.filter((entry) => entry.type === "package")) {
    const components = must(
      await admin.database
        .from("product_components")
        .select("component_id,quantity")
        .eq("package_id", ids[item.key]),
      "Baca komposisi paket"
    );

    const expected = components?.length === 1
      && components[0].component_id === donat.id
      && components[0].quantity === item.quantity;

    if (expected) continue;

    must(
      await admin.database
        .from("product_components")
        .delete()
        .eq("package_id", ids[item.key]),
      "Hapus komposisi lama"
    );

    must(
      await admin.database
        .from("product_components")
        .insert([
          {
            package_id: ids[item.key],
            component_id: donat.id,
            quantity: item.quantity,
          },
        ]),
      "Simpan komposisi paket"
    );

    console.log(`Komposisi diperbarui: ${item.name}`);
  }

  return { donatId: donat.id, donatName: single.name, donatUnit: single.unit };
}

function todayWita() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function ensureStock(storeId, product) {
  const balances = must(
    await admin.database
      .from("stock_balances")
      .select("product_id,quantity")
      .eq("product_id", product.donatId),
    "Baca stok"
  );

  let created = false;

  if (!balances?.length) {
    must(
      await admin.database
        .from("stock_balances")
        .insert([
          { product_id: product.donatId, store_id: storeId, quantity: OPENING_STOCK },
        ]),
      "Buat stok awal"
    );
    created = true;
    console.log(
      OPENING_STOCK > 0
        ? `Stok awal dibuat: ${OPENING_STOCK} ${product.donatUnit}`
        : `Stok awal dikosongkan: 0 ${product.donatUnit}`
    );
  } else {
    console.log(`Stok sudah ada: ${balances[0].quantity} ${product.donatUnit}`);
  }

  // Tanpa stok awal, tidak ada pergerakan opening yang dicatat.
  if (OPENING_STOCK <= 0) return;

  const movements = must(
    await admin.database
      .from("stock_movements")
      .select("id")
      .eq("store_id", storeId)
      .eq("product_id", product.donatId)
      .eq("source", "opening")
      .limit(1),
    "Baca ledger awal"
  );

  if (movements?.length) return;

  // Jangan menulis ledger yang tidak cocok dengan saldo yang sudah ada.
  if (!created && balances[0].quantity !== OPENING_STOCK) {
    console.log("Ledger awal tidak dibuat karena saldo stok sudah berbeda.");
    return;
  }

  must(
    await admin.database
      .from("stock_movements")
      .insert([
        {
          store_id: storeId,
          product_id: product.donatId,
          product_name: product.donatName,
          unit: product.donatUnit,
          delta: OPENING_STOCK,
          reason: "Stok awal",
          source: "opening",
          ref_type: "opening",
          business_date: todayWita(),
        },
      ]),
    "Tulis ledger awal"
  );
  console.log("Ledger stok awal dicatat.");
}

async function main() {
  console.log("Menyiapkan data awal Dapoer Ajung...");
  await ensureUser();
  const userId = await signInOwner();
  const { storeId } = await ensureStore(userId);
  const categoryId = await ensureCategory(storeId);
  const product = await ensureProducts(storeId, categoryId);
  await ensureStock(storeId, product);
  console.log("Selesai. Data awal siap dipakai.");
  console.log(`Login: ${OWNER_EMAIL}`);
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exitCode = 1;
});
