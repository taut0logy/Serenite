import httpx

from assistant.application.contact_ports import Channel
from serenite_kit.service_token import ServiceSigner


class NotifyClient:
    def __init__(self, http: httpx.AsyncClient, base_url: str, signer: ServiceSigner) -> None:
        self._http, self._url, self._signer = http, base_url.rstrip('/'), signer

    async def send(
        self, channel: Channel, to: str, template: str, locale: str, params: dict[str, str]
    ) -> None:
        res = await self._http.post(
            f'{self._url}/internal/messages',
            json={
                'channel': channel,
                'to': to,
                'template': template,
                'locale': locale,
                'params': params,
            },
            headers={'authorization': f'Bearer {self._signer.token("notify")}'},
        )
        res.raise_for_status()
