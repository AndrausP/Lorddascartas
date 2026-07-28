import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './lib/supabaseClient';
import { getClientId } from './lib/clientId';
import { Room, Player, attachAuthorityListeners, addJoinedPlayer, broadcastRoomUpdate } from './game/roomAuthority';

export function useGameSocket() {
  const channelRef = useRef(null);
  const changesChannelRef = useRef(null);
  const roomRef = useRef(null); // only set when this tab is the host authority
  const meIdRef = useRef(null);
  const joiningRef = useRef(false); // guards against double create/join (double-click, StrictMode)

  const [connected, setConnected] = useState(false);
  const [me, setMe] = useState(null); // { id, name }
  const [room, setRoom] = useState(null); // room_update payload
  const [draft, setDraft] = useState(null); // draft_offer payload
  const [shop, setShop] = useState(null); // shop_offer payload
  const [lineup, setLineup] = useState(null); // lineup_offer payload
  const [myTurn, setMyTurn] = useState(null); // your_turn payload
  const [opponentTurn, setOpponentTurn] = useState(null); // opponent_turn payload
  const [log, setLog] = useState([]); // combat / round events
  const [error, setError] = useState(null);
  const [gameOver, setGameOver] = useState(null);

  const handleIncoming = useCallback((msg) => {
    switch (msg.type) {
      case 'room_update':
        setRoom(msg);
        if (msg.phase !== 'draft') setDraft(null);
        if (msg.phase !== 'shop') setShop(null);
        if (msg.phase !== 'lineup') setLineup(null);
        if (msg.phase !== 'combat') {
          setMyTurn(null);
          setOpponentTurn(null);
        }
        break;
      case 'draft_offer':
        setDraft(msg);
        break;
      case 'pick_confirmed':
        setDraft(null);
        break;
      case 'shop_offer':
        setShop(msg);
        break;
      case 'shop_result':
        setShop(null);
        break;
      case 'lineup_offer':
        setLineup(msg);
        break;
      case 'lineup_confirmed':
        setLineup(null);
        break;
      case 'your_turn':
        setMyTurn(msg);
        setOpponentTurn(null);
        break;
      case 'opponent_turn':
        // sent privately to the defender only, so it's always relevant to me
        setOpponentTurn(msg);
        setMyTurn(null);
        break;
      case 'turn_result':
        // broadcast to the whole room (so spectators see it in the log); only
        // clear my attack/opponent panels if this turn actually involved me —
        // otherwise a concurrent duel's turn_result wipes my own pending turn
        if (msg.attackerId === meIdRef.current || msg.defenderId === meIdRef.current) {
          setMyTurn(null);
          setOpponentTurn(null);
        }
        setLog((l) => [...l, { kind: 'turn_result', ...msg }]);
        break;
      case 'status_tick':
        setLog((l) => [...l, { kind: 'status_tick', ...msg }]);
        break;
      case 'card_defeated':
        setLog((l) => [...l, { kind: 'card_defeated', ...msg }]);
        break;
      case 'card_enters':
        setLog((l) => [...l, { kind: 'card_enters', ...msg }]);
        break;
      case 'duel_end':
        setLog((l) => [...l, { kind: 'duel_end', ...msg }]);
        break;
      case 'duels_start':
        setLog((l) => [...l, { kind: 'duels_start', ...msg }]);
        break;
      case 'bye':
        setLog((l) => [...l, { kind: 'bye', ...msg }]);
        break;
      case 'round_end':
        setLog((l) => [...l, { kind: 'round_end', ...msg }]);
        break;
      case 'game_over':
        setGameOver(msg.winnerName);
        break;
      case 'error':
        setError(msg.message);
        setTimeout(() => setError(null), 4000);
        break;
      default:
        break;
    }
  }, []);

  const teardown = useCallback(() => {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    if (changesChannelRef.current) {
      supabase.removeChannel(changesChannelRef.current);
      changesChannelRef.current = null;
    }
    roomRef.current = null;
  }, []);

  const wireChannel = useCallback(
    (code, playerId) => {
      const channel = supabase.channel(`room:${code}`, {
        config: { broadcast: { self: true }, presence: { key: playerId } },
      });
      channel.on('broadcast', { event: 'room' }, ({ payload }) => handleIncoming(payload));
      channel.on('broadcast', { event: `p:${playerId}` }, ({ payload }) => handleIncoming(payload));
      channelRef.current = channel;
      return channel;
    },
    [handleIncoming]
  );

  const createParty = useCallback(
    async (name) => {
      if (joiningRef.current) return;
      joiningRef.current = true;
      setError(null);
      const { data, error: rpcError } = await supabase.rpc('create_room', {
        p_name: name,
        p_client_id: getClientId(),
      });
      if (rpcError) {
        setError(rpcError.message);
        joiningRef.current = false;
        return;
      }
      const { code, player_id: playerId } = data[0];
      meIdRef.current = playerId;

      const channel = wireChannel(code, playerId);
      const gameRoom = new Room(code, playerId, channel);
      gameRoom.players.set(playerId, new Player(playerId, name));
      roomRef.current = gameRoom;
      attachAuthorityListeners(channel, gameRoom);

      const changesChannel = supabase
        .channel(`players-changes:${code}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'players', filter: `room_code=eq.${code}` },
          ({ new: row }) => addJoinedPlayer(gameRoom, row.id, row.name)
        )
        .subscribe();
      changesChannelRef.current = changesChannel;

      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ playerId });
          setConnected(true);
          setMe({ id: playerId, name });
          broadcastRoomUpdate(gameRoom);
        }
      });
    },
    [wireChannel]
  );

  const joinParty = useCallback(
    async (name, code) => {
      if (joiningRef.current) return;
      joiningRef.current = true;
      setError(null);
      const upperCode = String(code || '').trim().toUpperCase();
      const { data, error: rpcError } = await supabase.rpc('join_room', {
        p_code: upperCode,
        p_name: name,
        p_client_id: getClientId(),
      });
      if (rpcError) {
        setError(rpcError.message);
        joiningRef.current = false;
        return;
      }
      const { player_id: playerId } = data[0];
      meIdRef.current = playerId;

      const channel = wireChannel(upperCode, playerId);
      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ playerId });
          setConnected(true);
          setMe({ id: playerId, name });
        }
      });
    },
    [wireChannel]
  );

  const send = useCallback((msg) => {
    if (!channelRef.current || !meIdRef.current) return;
    channelRef.current.send({ type: 'broadcast', event: 'action', payload: { playerId: meIdRef.current, msg } });
  }, []);

  useEffect(() => () => teardown(), [teardown]);

  return {
    connected,
    me,
    room,
    draft,
    shop,
    lineup,
    myTurn,
    opponentTurn,
    log,
    error,
    gameOver,
    createParty,
    joinParty,
    send,
  };
}
