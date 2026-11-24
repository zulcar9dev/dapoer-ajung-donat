import { PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";

const prisma = new PrismaClient();

const OWNER_EMAIL = (process.env.SEED_OWNER_EMAIL ?? "ajung@dapoer.id")
  .trim()
  .toLowerCase();
const OWNER_PASSWORD = process.env.SEED_OWNER_PASSWORD;
const OWNER_NAME = "Ajung";
const STORE_NAME = process.env.SEED_STORE_NAME ?? "Dapoer Ajung";
const OPENING_STOCK = Number(process.env.SEED_OPENING_STOCK ?? 96);

if (!Number.isInteger(OPENING_STOCK) || OPENING_STOCK < 0) {
  throw new Error("SEED_OPENING_STOCK harus bilangan bulat 0 atau lebih.");
}

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL wajib diisi di .env.local.");
}

if (!OWNER_PASSWORD || OWNER_PASSWORD.length < 8) {
  throw new Error(
    "SEED_OWNER_PASSWORD wajib diisi (minimal 8 karakter) di .env.local."
  );
}

const CATALOG = [
  {
    key: "donat",
    name: "Donat",
    type: "single",
    unit: "buah",
    price: 8000,
    description: "Donat siap jual. Harga sama untuk semua donat.",
    quantity: 0,
  },
  {
    key: "paket-4",
    name: "Paket 4",
    type: "package",
    unit: "paket",
    price: 30000,
    description: "Empat donat dalam satu paket.",
    quantity: 4,
  },
  {
    key: "paket-6",
    name: "Paket 6",
    type: "package",
    unit: "paket",
    price: 44000,
    description: "Enam donat untuk ngobrol sore.",
    quantity: 6,
  },
  {
    key: "paket-12",
    name: "Paket 12",
    type: "package",
    unit: "paket",
    price: 84000,
    description: "Dua belas donat, cocok untuk acara kecil.",
    quantity: 12,
  },
  {
    key: "paket-24",
    name: "Paket Kantor 24",
    type: "package",
    unit: "paket",
    price: 158000,
    description: "Dua puluh empat donat untuk rapat atau syukuran.",
    quantity: 24,
  },
];

function todayWita() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function dateOnly(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

async function ensureUser() {
  const passwordHash = await hash(OWNER_PASSWORD);
  const user = await prisma.user.upsert({
    where: { email: OWNER_EMAIL },
    update: { name: OWNER_NAME, passwordHash },
    create: { email: OWNER_EMAIL, name: OWNER_NAME, passwordHash },
  });
  console.log(`Akun pemilik siap: ${OWNER_EMAIL}`);
  return user.id;
}

async function ensureStore(userId) {
  const membership = await prisma.storeMember.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  if (membership) {
    const store = await prisma.store.findUnique({
      where: { id: membership.storeId },
    });
    console.log(`Toko sudah ada: ${store?.name ?? STORE_NAME}`);
    return store?.id ?? membership.storeId;
  }

  const store = await prisma.store.create({ data: { name: STORE_NAME } });
  await prisma.storeMember.create({
    data: { storeId: store.id, userId, role: "owner" },
  });
  console.log(`Toko dibuat: ${store.name}`);
  return store.id;
}

async function ensureCategory(storeId) {
  const existing = await prisma.category.findFirst({
    where: { storeId, name: { equals: "Donat", mode: "insensitive" } },
  });
  if (existing) return existing.id;

  const created = await prisma.category.create({
    data: { storeId, name: "Donat" },
  });
  console.log("Kategori dibuat: Donat");
  return created.id;
}

async function ensureProducts(storeId, categoryId) {
  const existing = await prisma.product.findMany({ where: { storeId } });
  const byName = new Map(existing.map((product) => [product.name, product]));
  const ids = {};

  const single = CATALOG.find((item) => item.type === "single");
  let donat = byName.get(single.name);

  if (!donat) {
    const legacy = byName.get("Donat Polos");
    if (legacy) {
      donat = await prisma.product.update({
        where: { id: legacy.id },
        data: { name: single.name, description: single.description },
      });
      console.log(`Nama produk diperbarui: ${single.name}`);
    }
  }

  if (!donat) {
    donat = await prisma.product.create({
      data: {
        storeId,
        categoryId,
        name: single.name,
        type: single.type,
        unit: single.unit,
        price: single.price,
        description: single.description,
        active: true,
      },
    });
    console.log(`Produk dibuat: ${single.name}`);
  } else {
    console.log(`Produk sudah ada: ${single.name}`);
  }

  ids[single.key] = donat.id;

  for (const item of CATALOG.filter((entry) => entry.type === "package")) {
    let product = byName.get(item.name);

    if (!product) {
      product = await prisma.product.create({
        data: {
          storeId,
          categoryId,
          name: item.name,
          type: item.type,
          unit: item.unit,
          price: item.price,
          description: item.description,
          active: true,
        },
      });
      console.log(`Produk dibuat: ${item.name}`);
    }

    ids[item.key] = product.id;
  }

  // Pastikan komposisi paket sesuai katalog tanpa menduplikasi.
  for (const item of CATALOG.filter((entry) => entry.type === "package")) {
    const packageId = ids[item.key];
    const components = await prisma.productComponent.findMany({
      where: { packageId },
    });

    const expected =
      components.length === 1 &&
      components[0].componentId === donat.id &&
      components[0].quantity === item.quantity;

    if (expected) continue;

    await prisma.productComponent.deleteMany({ where: { packageId } });
    await prisma.productComponent.create({
      data: {
        packageId,
        componentId: donat.id,
        quantity: item.quantity,
      },
    });
    console.log(`Komposisi diperbarui: ${item.name}`);
  }

  return { donatId: donat.id, donatName: single.name, donatUnit: single.unit };
}

async function ensureStock(storeId, product) {
  const balance = await prisma.stockBalance.findUnique({
    where: { productId: product.donatId },
  });

  let created = false;

  if (!balance) {
    await prisma.stockBalance.create({
      data: {
        productId: product.donatId,
        storeId,
        quantity: OPENING_STOCK,
      },
    });
    created = true;
    console.log(
      OPENING_STOCK > 0
        ? `Stok awal dibuat: ${OPENING_STOCK} ${product.donatUnit}`
        : `Stok awal dikosongkan: 0 ${product.donatUnit}`
    );
  } else {
    console.log(`Stok sudah ada: ${balance.quantity} ${product.donatUnit}`);
  }

  if (OPENING_STOCK <= 0) return;

  const movement = await prisma.stockMovement.findFirst({
    where: {
      storeId,
      productId: product.donatId,
      source: "opening",
    },
  });

  if (movement) return;

  // Jangan menulis ledger yang tidak cocok dengan saldo yang sudah ada.
  if (!created && balance && balance.quantity !== OPENING_STOCK) {
    console.log("Ledger awal tidak dibuat karena saldo stok sudah berbeda.");
    return;
  }

  await prisma.stockMovement.create({
    data: {
      storeId,
      productId: product.donatId,
      productName: product.donatName,
      unit: product.donatUnit,
      delta: OPENING_STOCK,
      reason: "Stok awal",
      source: "opening",
      refType: "opening",
      businessDate: dateOnly(todayWita()),
    },
  });
  console.log("Ledger stok awal dicatat.");
}

async function main() {
  console.log("Menyiapkan data awal Dapoer Ajung...");
  const userId = await ensureUser();
  const storeId = await ensureStore(userId);
  const categoryId = await ensureCategory(storeId);
  const product = await ensureProducts(storeId, categoryId);
  await ensureStock(storeId, product);
  console.log("Selesai. Data awal siap dipakai.");
  console.log(`Login: ${OWNER_EMAIL}`);
}

main()
  .catch((error) => {
    console.error(error.message ?? error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
