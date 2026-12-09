import httpx
from conftest import token
from psycopg_pool import AsyncConnectionPool

from assistant.domain.levels import grade
from assistant.infrastructure.pg_rules import PgRules
from serenite_kit.risk import detect_risk

URL = '/v1/assistant/admin/rule-sets'
ADMIN = token('root', 'admin')
BODY = {'entries': [{'id': 'a', 'level': 3, 'lang': 'en', 'pattern': 'Zebra Night'}]}


async def test_non_admin_is_forbidden(client: httpx.AsyncClient) -> None:
    for call in (
        client.get(URL, headers=token('u')),
        client.post(URL, json=BODY, headers=token('u')),
        client.post(f'{URL}/1/sign-off', headers=token('u')),
    ):
        res = await call
        assert (res.status_code, res.json()['code']) == (403, 'assistant.forbidden')


async def test_seed_is_an_unsigned_draft_with_both_languages(client: httpx.AsyncClient) -> None:
    sets = (await client.get(URL, headers=ADMIN)).json()['ruleSets']
    assert [(s['version'], s['status'], s['signedBy']) for s in sets] == [(1, 'draft', None)]
    seen = {(e['lang'], e['level']) for e in sets[0]['entries']}
    assert seen == {('en', 2), ('en', 3), ('bn', 2), ('bn', 3)}


async def test_sign_off_activates_and_retires_previous(
    client: httpx.AsyncClient, pool: AsyncConnectionPool
) -> None:
    rules = PgRules(pool)
    assert await rules.active_rules() == []
    assert (await client.post(f'{URL}/1/sign-off', headers=ADMIN)).status_code == 204
    again = await client.post(f'{URL}/1/sign-off', headers=ADMIN)
    assert (again.status_code, again.json()['code']) == (409, 'assistant.rule_set_not_draft')
    assert (await client.post(f'{URL}/99/sign-off', headers=ADMIN)).status_code == 404
    created = await client.post(URL, json=BODY, headers=ADMIN)
    assert (created.status_code, created.json()) == (201, {'version': 2})
    assert grade('zebra night', await rules.active_rules(), detect_risk) is None
    assert (await client.post(f'{URL}/2/sign-off', headers=ADMIN)).status_code == 204
    hit = grade('it is the ZEBRA night', await rules.active_rules(), detect_risk)
    assert (hit.level, hit.signed) == (3, True)  # type: ignore[union-attr]
    sets = (await client.get(URL, headers=ADMIN)).json()['ruleSets']
    assert [(s['version'], s['status'], s['signedBy']) for s in sets] == [
        (2, 'active', 'root'),
        (1, 'retired', 'root'),
    ]


async def test_draft_validation(client: httpx.AsyncClient) -> None:
    bad = {'entries': [{'id': 'a', 'level': 4, 'lang': 'en', 'pattern': 'x'}]}
    assert (await client.post(URL, json=bad, headers=ADMIN)).status_code == 422
    assert (await client.post(URL, json={'entries': []}, headers=ADMIN)).status_code == 422
