"""Command-line administration tool for PlayDeck Studio (users & password reset).

Usage (run from `backend/`):
  python -m app.cli create-admin --username admin --password yourpass --claim-existing
  python -m app.cli reset-password --username admin
  python -m app.cli list-users
"""

from __future__ import annotations

import argparse
import asyncio
from getpass import getpass
import sys

from sqlalchemy import func, select

from app import database
from app.models.project import Project
from app.models.user import User
from app.services.auth_service import (
    claim_unowned_projects,
    hash_password,
    revoke_user_sessions,
)


def _prompt_password(confirm: bool = True) -> str:
    pwd = getpass("New password (min 8 chars): ")
    if len(pwd) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    if confirm:
        again = getpass("Confirm password: ")
        if pwd != again:
            raise ValueError("Passwords do not match.")
    return pwd


async def create_or_update_admin(username: str, password: str, claim_existing: bool = False) -> tuple[User, int]:
    """Create an admin user (or update existing when claim_existing=True) and optionally claim unowned projects."""
    clean_username = username.strip().lower()
    if len(clean_username) < 3:
        raise ValueError("Username must be at least 3 characters.")

    await database.init_db()
    async with database.AsyncSessionLocal() as db:
        user = (await db.execute(select(User).where(User.username == clean_username))).scalar_one_or_none()
        if user is None:
            user = User(username=clean_username, password_hash=hash_password(password))
            db.add(user)
            await db.flush()
        else:
            if not claim_existing:
                raise ValueError(f"User '{clean_username}' already exists. Use 'reset-password' instead.")
            user.password_hash = hash_password(password)
            await revoke_user_sessions(db, user.id)

        claimed = await claim_unowned_projects(db, user.id) if claim_existing else 0
        await db.commit()
        await db.refresh(user)
        return user, claimed


async def reset_user_password(username: str, new_password: str) -> None:
    """Update a user's password and revoke all existing active sessions."""
    clean_username = username.strip().lower()
    await database.init_db()
    async with database.AsyncSessionLocal() as db:
        user = (await db.execute(select(User).where(User.username == clean_username))).scalar_one_or_none()
        if user is None:
            raise ValueError(f"User '{clean_username}' was not found.")
        user.password_hash = hash_password(new_password)
        await revoke_user_sessions(db, user.id)
        await db.commit()


async def list_registered_users() -> list[tuple[User, int]]:
    """Return every registered user paired with the count of owned projects."""
    await database.init_db()
    async with database.AsyncSessionLocal() as db:
        users = (await db.execute(select(User).order_by(User.created_at))).scalars().all()
        result: list[tuple[User, int]] = []
        for u in users:
            cnt = int(
                (
                    await db.execute(select(func.count(Project.id)).where(Project.owner_id == u.id))
                ).scalar_one()
                or 0
            )
            result.append((u, cnt))
        return result


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m app.cli",
        description="PlayDeck Studio authentication & database administration CLI",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_create = sub.add_parser("create-admin", help="Create an admin user and optionally claim unowned projects")
    p_create.add_argument("--username", required=True, help="Username (e.g. admin)")
    p_create.add_argument("--password", default="", help="Password (min 8 chars; prompted securely if omitted)")
    p_create.add_argument(
        "--claim-existing",
        action="store_true",
        help="Assign all existing unowned projects in SQLite to this user",
    )

    p_reset = sub.add_parser("reset-password", help="Reset a user's password and invalidate active sessions")
    p_reset.add_argument("--username", required=True, help="Target username")
    p_reset.add_argument("--password", default="", help="New password (min 8 chars; prompted securely if omitted)")

    sub.add_parser("list-users", help="List registered PlayDeck Studio accounts")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        if args.command == "create-admin":
            pwd = args.password or _prompt_password(confirm=True)
            user, claimed = asyncio.run(
                create_or_update_admin(args.username, pwd, claim_existing=bool(args.claim_existing))
            )
            print(f"User '{user.username}' ready (id={user.id}). Claimed {claimed} existing project(s).")
            return 0

        if args.command == "reset-password":
            pwd = args.password or _prompt_password(confirm=True)
            asyncio.run(reset_user_password(args.username, pwd))
            print(f"Password updated for '{args.username.strip().lower()}'. All old sessions revoked.")
            return 0

        if args.command == "list-users":
            rows = asyncio.run(list_registered_users())
            if not rows:
                print("No users registered yet. Start the app to run First-Time Owner Setup.")
                return 0
            for user, project_count in rows:
                print(
                    f"- {user.username} | projects={project_count} | created={user.created_at.isoformat()}"
                )
            return 0
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
