import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { findUserByClerkId } from "@/lib/user";
import { decideNavLinksAccess } from "@/lib/access";
import NavLink from "./nav-link";

export default async function AdminNav() {
  const { isAuthenticated, userId } = await auth();

  if (!isAuthenticated) return null;

  const user = await findUserByClerkId(prisma, userId);
  const decide = decideNavLinksAccess(user);

  if (!decide.otRequests && !decide.team && !decide.departments) return null;

  return (
    <>
      {decide.otRequests && <NavLink href="/ot-requests">OT requests</NavLink>}
      {decide.team && <NavLink href="/team">Team</NavLink>}
      {decide.departments && <NavLink href="/departments">Departments</NavLink>}
    </>
  );
}
