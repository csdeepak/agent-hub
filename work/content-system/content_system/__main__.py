"""Command line: python -m content_system db-up | serve | demo | report | reset | linkedin ... | youtube ... |
instagram ... | checks"""

import argparse
import getpass
import json
import logging
import sys
from pathlib import Path

from . import config, db, demo, livecheck, netguard

CLI_DEMO_DATABASE = "content_step6"


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="python -m content_system", description=__doc__)
    parser.add_argument("--data", default=str(demo.DEFAULT_DATA_DIR), help="demo data folder (default: ./data)")
    parser.add_argument("--database", default=None, help="PostgreSQL database (default: the one in postgres.env)")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("db-up", help="start PostgreSQL in Docker on 127.0.0.1 (creates postgres.env on first run)")
    serve = sub.add_parser("serve", help="start the review screen on 127.0.0.1")
    serve.add_argument("--port", type=int, default=4320)
    sub.add_parser("demo", help=f"run handoff step 6 in a fresh '{CLI_DEMO_DATABASE}' database and print the result")
    sub.add_parser("report", help="print supported, simulated, manual and blocked capabilities")
    sub.add_parser("reset", help="empty the demo database and data folder, then rebuild the three drafts")
    for platform, module in livecheck.providers().items():
        p = sub.add_parser(platform, help=f"step 7: read-only {module.TITLE} check for your own account")
        p_sub = p.add_subparsers(dest="action", required=True)
        p_sub.add_parser("setup", help=f"save your {module.TITLE} app's {' and '.join(module.SETUP_PROMPTS)} "
                                       "(encrypted)")
        p_connect = p_sub.add_parser("connect", help=f"sign in on {module.TITLE}'s own page in your browser")
        p_connect.add_argument("--with-posting-scope", action="store_true",
                               help=f"also ask for {module.POSTING_SCOPE.rsplit('/', 1)[-1]} (posting). "
                                    "Not needed for step 7.")
        p_connect.add_argument("--port", type=int, default=None,
                               help=f"callback port (default {module.CALLBACK_PORT})")
        p_connect.add_argument("--redirect-uri", default=None,
                               help=f"redirect URL registered with {module.TITLE}, if not "
                                    f"{module.redirect_uri()} (an https one makes you paste the address)")
        p_check = p_sub.add_parser("check", help="read the sign-in's scopes and your account; record the report")
        p_check.add_argument("--json", action="store_true", help="print the whole report as JSON")
        p_sub.add_parser("forget", help="delete the stored app secret and tokens from this laptop")
    checks = sub.add_parser("checks", help="step 7 for all platforms: latest reports, for you and the agents")
    checks.add_argument("--live", action="store_true",
                        help="run the read-only check for each platform first (reads only; nothing is posted)")
    checks.add_argument("--json", action="store_true", help="print the reports as JSON")
    args = parser.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    data_dir = Path(args.data)

    if args.command == "db-up":
        print(config.db_up())
        return 0
    if args.command == "serve":
        from .server import serve as run_server

        run_server(data_dir, args.port, args.database)
        return 0

    if args.command in livecheck.PLATFORMS:
        return _provider(args)
    if args.command == "checks":
        return _checks(args)

    netguard.install(allow_loopback=False, allow=[(config.HOST, config.PORT)])
    if args.command == "demo":
        database = args.database or CLI_DEMO_DATABASE
        db.create_database(database)
        step6_data = data_dir / database
        conn = demo.setup(step6_data, fresh=True, database=database)
        try:
            print(json.dumps(demo.run_step6(conn, step6_data), indent=2, ensure_ascii=False))
        finally:
            conn.close()
    elif args.command == "report":
        conn = demo.setup(data_dir, database=args.database)
        try:
            print(json.dumps(demo.capability_report(conn, data_dir), indent=2, ensure_ascii=False))
        finally:
            conn.close()
    elif args.command == "reset":
        demo.setup(data_dir, fresh=True, database=args.database).close()
        print(f"Demo rebuilt (database {args.database or config.settings()['POSTGRES_DB']}, files in {data_dir})")
    return 0


FORGET_HINT = {
    "linkedin": "remove the app from your LinkedIn account's permitted apps",
    "youtube": "remove the app at https://myaccount.google.com/permissions",
    "instagram": "remove the app under Instagram settings > Apps and websites",
}


def _provider(args) -> int:
    from .secretstore import SecretStoreError

    try:
        return _provider_action(args)
    except (livecheck.ProviderError, SecretStoreError, ValueError) as e:
        print(f"Stopped: {e}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("Stopped.", file=sys.stderr)
        return 1


def _provider_action(args) -> int:
    from .secretstore import SecretStore

    module = livecheck.providers()[args.command]
    store = SecretStore()
    if args.action == "setup":
        print(f"Before this, at {module.SETUP_SITE}:")
        for step in module.setup_steps()[:-2]:
            print("  - " + step)
        id_label, secret_label = module.SETUP_PROMPTS
        client_id = input(f"{id_label}: ")
        client_secret = getpass.getpass(f"{secret_label} (hidden while you type): ")
        path = module.save_app(store, client_id, client_secret)
        print(f"Saved, encrypted for your Windows user, in {path}")
        print(f"Next: {module.CLI} connect")
        return 0
    if args.action == "forget":
        removed = module.forget(store)
        print(f"Deleted the stored {module.TITLE} app secret and tokens." if removed else "Nothing was stored.")
        print(f"To also withdraw the app's access, {FORGET_HINT[args.command]}.")
        return 0

    # connect and check reach only this platform's hosts (and, for check, the local database).
    allow = list(module.NETWORK_ALLOW)
    if args.action == "check":
        allow.append((config.HOST, config.PORT))
    netguard.install(allow_loopback=False, allow=allow)

    if args.action == "connect":
        if not store.load(module.STORE_NAME).get("client_secret"):
            raise module.ProviderError(f"no {module.TITLE} app saved yet: run `{module.CLI} setup` first")
        scopes = list(module.IDENTITY_SCOPES) + ([module.POSTING_SCOPE] if args.with_posting_scope else [])
        print(f"Opening {module.TITLE}'s sign-in page in your browser. Sign in and approve there.")
        print("Asking for: " + " ".join(s.rsplit("/", 1)[-1] for s in scopes))
        result = module.connect(store, port=args.port or module.CALLBACK_PORT,
                                with_posting_scope=args.with_posting_scope, redirect=args.redirect_uri)
        print(f"Connected. Scopes granted: {', '.join(result['granted_scopes'])}")
        if result.get("token_expires_local"):
            print(f"Token stored encrypted; it expires {result['token_expires_local']}.")
        if result.get("refresh_token"):
            print(f"Refresh token: {result['refresh_token']}.")
        print(f"Next: {module.CLI} check")
        return 0

    conn = db.connect(args.database)
    try:
        db.migrate(conn)
        report = module.check(store, conn=conn)
        livecheck.write_status(conn)
    finally:
        conn.close()
    print(json.dumps(report, indent=2, ensure_ascii=False) if args.json else "\n".join(module.summary_lines(report)))
    return 1 if report["status"] == "error" else 0


def _checks(args) -> int:
    """All platforms at once: the latest stored reports, or (--live) fresh read-only checks first."""
    from .secretstore import SecretStore

    modules = livecheck.providers()
    allow = [(config.HOST, config.PORT)]
    if args.live:
        for module in modules.values():
            allow += module.NETWORK_ALLOW
    netguard.install(allow_loopback=False, allow=allow)
    conn = db.connect(args.database)
    try:
        db.migrate(conn)
        if args.live:
            store = SecretStore()
            for module in modules.values():
                module.check(store, conn=conn)
        reports = {platform: module.latest(conn) for platform, module in modules.items()}
        paths = livecheck.write_status(conn)
    finally:
        conn.close()
    if args.json:
        print(json.dumps(reports, indent=2, ensure_ascii=False))
    else:
        for platform, module in modules.items():
            report = reports[platform]
            print("\n".join(module.summary_lines(report)) if report else f"{module.TITLE}: never checked")
            print()
        print(f"Agent view written to {paths[0]} and {paths[1].name}")
    return 1 if any(r and r["status"] == "error" for r in reports.values()) else 0


if __name__ == "__main__":
    sys.exit(main())
