import "dotenv/config";
import { randomBytes } from "node:crypto";
import { prisma } from "../../src/config/database";
import { getWhitelistedUsers } from "../../src/config/whitelistConfig";
import { hashPassword } from "../../src/services/authService";

async function main() {
  const users = getWhitelistedUsers();

  for (const user of users) {
    const existing = await prisma.admin.findFirst({
      where: {
        OR: [{ email: user.email }, { username: user.username }],
      },
      select: { id: true, username: true, email: true, role: true },
    });

    if (existing) {
      await prisma.admin.update({
        where: { id: existing.id },
        data: {
          email: user.email,
          role: user.role,
          isActive: true,
        },
      });
      console.log(`Verified existing allowlisted account: ${user.email} (${user.role})`);
    } else {
      const placeholderHash = await hashPassword(randomBytes(24).toString("hex"));
      await prisma.admin.create({
        data: {
          username: user.username,
          email: user.email,
          name: user.name,
          role: user.role,
          isActive: true,
          passwordHash: placeholderHash,
        },
      });
      console.log(`Created allowlisted account: ${user.email} (${user.role})`);
    }
  }
}

main()
  .catch((error) => {
    console.error(
      "Failed to seed allowlisted admins:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
