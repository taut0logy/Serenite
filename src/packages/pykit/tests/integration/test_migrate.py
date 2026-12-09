from pathlib import Path

import pytest
from psycopg_pool import AsyncConnectionPool

from serenite_kit.migrate import migrate


async def test_applies_once_and_refuses_missing(pool: AsyncConnectionPool, tmp_path: Path) -> None:
    (tmp_path / '0001_a.sql').write_text('create table t1 (id int);')
    (tmp_path / '0002_b.sql').write_text('create table t2 (id int); insert into t2 values (1);')
    async with pool.connection() as conn:
        assert await migrate(conn, tmp_path) == ['0001_a.sql', '0002_b.sql']
        assert await migrate(conn, tmp_path) == []
        (tmp_path / '0001_a.sql').unlink()
        with pytest.raises(RuntimeError, match='missing'):
            await migrate(conn, tmp_path)
