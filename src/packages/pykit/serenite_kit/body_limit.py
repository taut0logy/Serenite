from typing import Any

from serenite_kit.problems import problem

MAX_BYTES = 262144


class BodyLimit:
    def __init__(self, app: Any, max_bytes: int = MAX_BYTES) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        if scope['type'] != 'http':
            await self.app(scope, receive, send)
            return
        declared = dict(scope['headers']).get(b'content-length', b'')
        if declared.isdigit() and int(declared) > self.max_bytes:
            await self._reject(scope, send)
            return
        seen = 0
        rejected = False

        async def guarded_receive() -> Any:
            nonlocal seen, rejected
            if rejected:
                return {'type': 'http.disconnect'}
            message = await receive()
            if message['type'] == 'http.request':
                seen += len(message.get('body', b''))
                if seen > self.max_bytes:
                    rejected = True
                    await self._reject(scope, send)
                    return {'type': 'http.disconnect'}
            return message

        async def guarded_send(message: Any) -> None:
            if not rejected:
                await send(message)

        await self.app(scope, guarded_receive, guarded_send)

    async def _reject(self, scope: Any, send: Any) -> None:
        async def no_body() -> Any:
            return {'type': 'http.disconnect'}

        await problem(413, 'request.too_large')(scope, no_body, send)
