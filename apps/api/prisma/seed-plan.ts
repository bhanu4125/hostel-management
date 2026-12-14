/**
 * Pure, deterministic seed data plan. Kept separate from the Prisma
 * execution in seed.ts so the shape (counts, uniqueness, referential
 * integrity) can be unit-tested without a database.
 *
 * Scale (per spec): 6 roles, 3 blocks, 9 floors, 60 rooms, 150 beds,
 * sample students/staff, 28 mess menus, 24 fee invoices.
 */

export const SEED_PASSWORD = "SeedPass1!";

export type SeedRoleName =
  "STUDENT" | "WARDEN" | "CARETAKER" | "MESS_MANAGER" | "ACCOUNTANT" | "ADMIN";

export interface SeedUser {
  email: string;
  fullName: string;
  role: SeedRoleName;
  phone: string;
  gender: "MALE" | "FEMALE" | "OTHER";
}

export interface SeedRoom {
  blockName: string;
  floorNumber: number;
  roomNumber: string;
  roomType: string;
  capacity: number;
}

export interface SeedBed {
  roomNumber: string;
  bedNumber: string;
  label: string;
}

export interface SeedAllocation {
  studentEmail: string;
  roomNumber: string;
  bedNumber: string;
  startDate: string;
}

export interface SeedMenu {
  dayOfWeek: number;
  mealType: "BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER";
  items: string;
}

export interface SeedInvoice {
  studentEmail: string;
  invoiceNumber: string;
  amount: number;
  paidAmount: number;
  dueDate: string;
  status: "PAID" | "UNPAID" | "PARTIALLY_PAID" | "OVERDUE";
}

export interface SeedPlan {
  roles: { name: SeedRoleName; description: string }[];
  blocks: { name: string; description: string }[];
  floors: { blockName: string; floorNumber: number; name: string }[];
  rooms: SeedRoom[];
  beds: SeedBed[];
  users: SeedUser[];
  allocations: SeedAllocation[];
  menus: SeedMenu[];
  invoices: SeedInvoice[];
}

const BLOCKS = [
  { name: "A", description: "Senior boys block" },
  { name: "B", description: "Junior boys block" },
  { name: "C", description: "Girls block" },
];

/** Rooms per floor within each block: 7 + 7 + 6 = 20 per block, 60 total. */
const ROOMS_PER_FLOOR = [7, 7, 6];

const FIRST_NAMES = [
  "Aarav",
  "Ananya",
  "Arjun",
  "Diya",
  "Kabir",
  "Meera",
  "Nikhil",
  "Priya",
  "Rahul",
  "Sanya",
  "Vikram",
  "Zoya",
];
const LAST_NAMES = [
  "Sharma",
  "Patel",
  "Reddy",
  "Khan",
  "Iyer",
  "Das",
  "Nair",
  "Gupta",
  "Rao",
  "Mehta",
  "Singh",
  "Kaur",
];

const MEAL_DISHES: Record<SeedMenu["mealType"], string[]> = {
  BREAKFAST: ["Idli sambar", "Pongal", "Poha", "Upma", "Dosa", "Puri bhaji", "Uttapam"],
  LUNCH: [
    "Rice, dal, sabzi, roti",
    "Pulao, raita, salad",
    "Sambar rice, poriyal",
    "Curd rice, pickle",
    "Lemon rice, papad",
    "Veg pulao, kurma",
    "Tomato rasam, beans",
  ],
  SNACKS: [
    "Tea & biscuits",
    "Samosa",
    "Mixture & banana",
    "Bread pakora",
    "Boiled corn",
    "Bonda",
    "Fruit bowl",
  ],
  DINNER: [
    "Chapati, paneer butter masala",
    "Rice, dal fry, aloo gobi",
    "Jeera rice, mix veg",
    "Chapati, palak dal",
    "Fried rice, manchurian",
    "Puri, kurma",
    "Rice, sambar, fryums",
  ],
};

const INVOICE_STATUSES: SeedInvoice["status"][] = ["PAID", "UNPAID", "PARTIALLY_PAID", "OVERDUE"];

function buildRoomsAndBeds(): { rooms: SeedRoom[]; beds: SeedBed[] } {
  const rooms: SeedRoom[] = [];
  const beds: SeedBed[] = [];
  let roomIndex = 0;

  for (const block of BLOCKS) {
    for (let floor = 1; floor <= 3; floor += 1) {
      const roomCount = ROOMS_PER_FLOOR[floor - 1] ?? 0;
      for (let i = 1; i <= roomCount; i += 1) {
        const roomNumber = `${block.name}-${floor}${String(i).padStart(2, "0")}`;
        // Alternating 3/2 capacities across 60 rooms sum to exactly 150 beds.
        const capacity = roomIndex % 2 === 0 ? 3 : 2;
        rooms.push({
          blockName: block.name,
          floorNumber: floor,
          roomNumber,
          roomType: roomIndex % 5 === 4 ? "DELUXE" : "STANDARD",
          capacity,
        });
        for (let bed = 1; bed <= capacity; bed += 1) {
          beds.push({
            roomNumber,
            bedNumber: `B${bed}`,
            label: `${roomNumber} Bed ${bed}`,
          });
        }
        roomIndex += 1;
      }
    }
  }
  return { rooms, beds };
}

function buildUsers(): SeedUser[] {
  const users: SeedUser[] = [
    {
      email: "admin@seed.local",
      fullName: "System Administrator",
      role: "ADMIN",
      phone: "+91 90000-00001",
      gender: "OTHER",
    },
    {
      email: "warden.a@seed.local",
      fullName: "Asha Warden",
      role: "WARDEN",
      phone: "+91 90000-00002",
      gender: "FEMALE",
    },
    {
      email: "warden.b@seed.local",
      fullName: "Bharat Warden",
      role: "WARDEN",
      phone: "+91 90000-00003",
      gender: "MALE",
    },
    {
      email: "warden.c@seed.local",
      fullName: "Chitra Warden",
      role: "WARDEN",
      phone: "+91 90000-00004",
      gender: "FEMALE",
    },
    {
      email: "caretaker1@seed.local",
      fullName: "Chetan Care",
      role: "CARETAKER",
      phone: "+91 90000-00005",
      gender: "MALE",
    },
    {
      email: "caretaker2@seed.local",
      fullName: "Charu Care",
      role: "CARETAKER",
      phone: "+91 90000-00006",
      gender: "FEMALE",
    },
    {
      email: "mess@seed.local",
      fullName: "Manju Mess Manager",
      role: "MESS_MANAGER",
      phone: "+91 90000-00007",
      gender: "FEMALE",
    },
    {
      email: "accounts@seed.local",
      fullName: "Arun Accountant",
      role: "ACCOUNTANT",
      phone: "+91 90000-00008",
      gender: "MALE",
    },
  ];

  for (let i = 0; i < 48; i += 1) {
    const first = FIRST_NAMES[i % FIRST_NAMES.length] ?? "Student";
    const last = LAST_NAMES[Math.floor(i / FIRST_NAMES.length)] ?? "Seed";
    users.push({
      email: `student${String(i + 1).padStart(2, "0")}@seed.local`,
      fullName: `${first} ${last}`,
      role: "STUDENT",
      phone: `+91 98${String(100000 + i * 137).slice(0, 8)}`,
      gender: i % 3 === 0 ? "FEMALE" : i % 3 === 1 ? "MALE" : "OTHER",
    });
  }
  return users;
}

export function buildSeedPlan(): SeedPlan {
  const { rooms, beds } = buildRoomsAndBeds();
  const users = buildUsers();
  const students = users.filter((user) => user.role === "STUDENT");

  const allocations: SeedAllocation[] = students.map((student, index) => {
    const bed = beds[index];
    if (!bed) throw new Error(`No bed available for ${student.email}`);
    return {
      studentEmail: student.email,
      roomNumber: bed.roomNumber,
      bedNumber: bed.bedNumber,
      startDate: "2026-09-01",
    };
  });

  const menus: SeedMenu[] = [];
  for (let day = 0; day < 7; day += 1) {
    for (const mealType of Object.keys(MEAL_DISHES) as SeedMenu["mealType"][]) {
      menus.push({
        dayOfWeek: day,
        mealType,
        items: MEAL_DISHES[mealType][day] ?? "",
      });
    }
  }

  const invoices: SeedInvoice[] = students.slice(0, 24).map((student, index) => {
    const status = INVOICE_STATUSES[index % INVOICE_STATUSES.length] ?? "UNPAID";
    const amount = 45000 - (index % 4) * 5000;
    return {
      studentEmail: student.email,
      invoiceNumber: `INV-2026-${String(index + 1).padStart(3, "0")}`,
      amount,
      paidAmount: status === "PAID" ? amount : status === "PARTIALLY_PAID" ? amount / 2 : 0,
      dueDate: `2026-${String(10 + (index % 3)).padStart(2, "0")}-15`,
      status,
    };
  });

  return {
    roles: [
      { name: "STUDENT", description: "Hostel resident" },
      { name: "WARDEN", description: "Hostel administrator" },
      { name: "CARETAKER", description: "Floor operations" },
      { name: "MESS_MANAGER", description: "Mess and meals" },
      { name: "ACCOUNTANT", description: "Fees and invoices" },
      { name: "ADMIN", description: "Full system access" },
    ],
    blocks: BLOCKS.map((block) => ({ ...block })),
    floors: BLOCKS.flatMap((block) =>
      [1, 2, 3].map((floorNumber) => ({
        blockName: block.name,
        floorNumber,
        name: `${block.name} Floor ${floorNumber}`,
      })),
    ),
    rooms,
    beds,
    users,
    allocations,
    menus,
    invoices,
  };
}
