import type { types } from 'mediasoup-client';
import type { SignalingClient } from './signaling-client';

type Source = 'mic' | 'cam' | 'screen';
type Params = Record<string, unknown>;
export type ConsumeParams = {
  id: string;
  producerId: string;
  kind: 'audio' | 'video';
  rtpParameters: Params;
};

const CAM_LAYERS = [
  { rid: 'r0', scaleResolutionDownBy: 4, maxBitrate: 150_000, scalabilityMode: 'L1T1' },
  { rid: 'r1', scaleResolutionDownBy: 2, maxBitrate: 500_000, scalabilityMode: 'L1T1' },
  { rid: 'r2', scaleResolutionDownBy: 1, maxBitrate: 1_200_000, scalabilityMode: 'L1T1' },
];

export function createMediaSession(client: SignalingClient) {
  let device: types.Device | null = null;
  let send: types.Transport | null = null;
  let recv: types.Transport | null = null;
  let iceServers: RTCIceServer[] = [];
  const producers = new Map<string, types.Producer>();
  const consumers = new Map<string, types.Consumer>();

  const restartOnTrouble = (transport: types.Transport) =>
    transport.on('connectionstatechange', (state) => {
      if (state !== 'failed' || transport.closed) return;
      void client
        .request('transport.restartIce', { transportId: transport.id })
        .then(({ iceParameters }) =>
          transport.restartIce({ iceParameters: iceParameters as unknown as types.IceParameters }),
        )
        .catch(() => undefined);
    });

  const create = async (direction: 'send' | 'recv') => {
    if (!device) throw new Error('media session not loaded');
    const params = await client.request('transport.create', { direction });
    const options = {
      id: params.transportId,
      iceParameters: params.iceParameters,
      iceCandidates: params.iceCandidates,
      dtlsParameters: params.dtlsParameters,
      iceServers,
    } as unknown as types.TransportOptions;
    const transport =
      direction === 'send'
        ? device.createSendTransport(options)
        : device.createRecvTransport(options);
    transport.on('connect', ({ dtlsParameters }, done, fail) => {
      client
        .request('transport.connect', {
          transportId: transport.id,
          dtlsParameters: dtlsParameters,
        })
        .then(() => done(), fail);
    });
    if (direction === 'send')
      transport.on('produce', ({ kind, rtpParameters, appData }, done, fail) => {
        client
          .request('produce', {
            transportId: transport.id,
            kind,
            rtpParameters: rtpParameters,
            source: appData['source'] as Source,
          })
          .then(({ producerId }) => done({ id: producerId }), fail);
      });
    restartOnTrouble(transport);
    return transport;
  };

  const sendTransport = async () => (send ??= await create('send'));
  const recvTransport = async () => (recv ??= await create('recv'));

  return {
    async load(routerRtpCapabilities: Params, ice: Params[]) {
      const { Device } = await import('mediasoup-client');
      device = new Device();
      await device.load({
        routerRtpCapabilities: routerRtpCapabilities,
      });
      iceServers = ice as unknown as RTCIceServer[];
      return device.rtpCapabilities as unknown as Params;
    },
    sendTransport,
    recvTransport,
    async publish(track: MediaStreamTrack, source: Source) {
      const transport = await sendTransport();
      const producer = await transport.produce({
        track,
        appData: { source },
        stopTracks: false,
        ...(source === 'cam' && { encodings: CAM_LAYERS }),
      });
      producers.set(producer.id, producer);
      return producer;
    },
    async consume(params: ConsumeParams) {
      const transport = await recvTransport();
      const consumer = await transport.consume({
        id: params.id,
        producerId: params.producerId,
        kind: params.kind,
        rtpParameters: params.rtpParameters as unknown as types.RtpParameters,
      });
      consumers.set(consumer.id, consumer);
      return consumer;
    },
    closeProducer(id: string) {
      producers.get(id)?.close();
      producers.delete(id);
    },
    closeConsumer(id: string) {
      consumers.get(id)?.close();
      consumers.delete(id);
    },
    close() {
      send?.close();
      recv?.close();
      send = recv = null;
      producers.clear();
      consumers.clear();
    },
  };
}

export type MediaSession = ReturnType<typeof createMediaSession>;
