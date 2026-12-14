"""Blocks outbound network access while the demo or its tests run.

install(allow_loopback=False, allow=[(host, port)]) refuses every connection and DNS lookup except
the listed ones; the tests allow only the PostgreSQL container on 127.0.0.1:5433. The review server
installs it with loopback allowed. A listed host name also allows the addresses it resolves to, on
the listed port only (the LinkedIn check lists www.linkedin.com:443 and api.linkedin.com:443).
"""

import ipaddress
import socket


class NetworkBlocked(ConnectionError):
    pass


_original = {}
_attempts = []


def _is_loopback(host) -> bool:
    if host in (None, "localhost"):
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def install(allow_loopback: bool = True, allow=()) -> None:
    if _original:
        return
    allowed = {(h, int(p)) for h, p in allow}
    resolved = set()
    _original["connect"] = socket.socket.connect
    _original["connect_ex"] = socket.socket.connect_ex
    _original["getaddrinfo"] = socket.getaddrinfo

    def _check(address):
        host = address[0] if isinstance(address, tuple) else address
        port = address[1] if isinstance(address, tuple) and len(address) > 1 else None
        if allow_loopback and _is_loopback(host):
            return
        if any(h == host and (port is None or p == int(port)) for h, p in allowed | resolved):
            return
        _attempts.append(repr(address))
        raise NetworkBlocked(f"outbound network is blocked in the offline demo: {address!r}")

    def connect(self, address):
        _check(address)
        return _original["connect"](self, address)

    def connect_ex(self, address):
        _check(address)
        return _original["connect_ex"](self, address)

    def getaddrinfo(host, port=None, *args, **kwargs):
        numeric = isinstance(port, int) or (isinstance(port, str) and port.isdigit())
        _check((host, int(port)) if numeric else (host,))
        infos = _original["getaddrinfo"](host, port, *args, **kwargs)
        if numeric and not (allow_loopback and _is_loopback(host)):
            # The connect that follows uses the resolved address; allow exactly those, on this port.
            resolved.update((info[4][0], int(port)) for info in infos)
        return infos

    socket.socket.connect = connect
    socket.socket.connect_ex = connect_ex
    socket.getaddrinfo = getaddrinfo


def uninstall() -> None:
    if not _original:
        return
    socket.socket.connect = _original.pop("connect")
    socket.socket.connect_ex = _original.pop("connect_ex")
    socket.getaddrinfo = _original.pop("getaddrinfo")


def attempts() -> list:
    return list(_attempts)


def reset_attempts() -> None:
    _attempts.clear()
