import pytest


@pytest.fixture(scope="session", autouse=True)
def credentials_for_tests():
    """Identifiants factices réservés aux tests, jamais au serveur réel."""
    with pytest.MonkeyPatch.context() as env:
        env.setenv("DATA_API_SECRET", "a" * 64)
        env.setenv("DATA_API_RATE_LIMIT_MAX_REQUESTS", "10000")
        yield
