import React, { useEffect, useState } from 'react';
import { supabase, MODERATOR_ACCESS_CODE, PALMPAY_ACCOUNT } from './config/supabase';
import { MAIN_TRACK, SAFE_INDICES, PLAYER_CONFIGS, NAIJA_BANTER, PIP_PATTERNS } from './data/ludoConfig';
import { playTone } from './utils/sound';

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function canTokenMove(steps, dieVal) {
  if (steps === 56) return false;
  if (steps === -1) return dieVal === 6;
  return steps + dieVal <= 56;
}

function getPlayableTokens(player, dieVal) {
  return player.tokens.reduce((acc, s, idx) => {
    if (canTokenMove(s, dieVal)) acc.push(idx);
    return acc;
  }, []);
}

function getTokenCoords(player, steps, tokenIdx) {
  if (steps === -1) return player.yard[tokenIdx];
  if (steps <= 50) return MAIN_TRACK[(player.startIdx + steps) % 52];
  return player.homeStretch[Math.min(steps - 51, 5)];
}

function DieFace({ value, selected, used, rolling, onClick }) {
  const pips = PIP_PATTERNS[value] || PIP_PATTERNS[6];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={used}
      className={`w-14 h-14 rounded-xl bg-gradient-to-br from-white to-slate-200 p-1.5 grid grid-cols-3 grid-rows-3 shadow-[0_5px_0_#94a3b8] transition ${
        rolling ? 'animate-bounce' : ''
      } ${selected && !used ? 'ring-4 ring-amber-400 -translate-y-1' : ''} ${
        used ? 'opacity-35 scale-95 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      {Array.from({ length: 9 }).map((_, i) => (
        <span key={i} className="flex items-center justify-center">
          {pips.includes(i) && (
            <span
              className={`rounded-full ${
                value === 6 ? 'w-2.5 h-2.5 bg-red-600' : 'w-2 h-2 bg-slate-900'
              }`}
            />
          )}
        </span>
      ))}
    </button>
  );
}

export default function App() {
  const [playerId] = useState(() => {
    const existing = localStorage.getItem('sl_player_id');
    if (existing) return existing;
    const generated = 'SL-' + Math.floor(1000 + Math.random() * 9000);
    localStorage.setItem('sl_player_id', generated);
    return generated;
  });

  const [tab, setTab] = useState('lobby');
  const [balance, setBalance] = useState(() => parseInt(localStorage.getItem('sl_balance') || '1500', 10));
  const [mode, setMode] = useState('tournament');
  const [playerCount, setPlayerCount] = useState(2);
  const [winType, setWinType] = useState('quick');
  const [stake, setStake] = useState(500);
  const [roomCode, setRoomCode] = useState(() => 'SL-' + Math.floor(1000 + Math.random() * 9000));

  // Deposit & Moderator state
  const [deposits, setDeposits] = useState(() => JSON.parse(localStorage.getItem('sl_deposits') || '[]'));
  const [depositAmount, setDepositAmount] = useState('');
  const [depositSender, setDepositSender] = useState('');
  const [modUnlocked, setModUnlocked] = useState(false);
  const [modCodeInput, setModCodeInput] = useState('');
  const [winnerInfo, setWinnerInfo] = useState(null);

  // Game state
  const [game, setGame] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [banter, setBanter] = useState({
    speaker: 'Arena Host',
    text: 'Roll your double dice to enter the Smart Ludo arena!'
  });

  useEffect(() => {
    localStorage.setItem('sl_balance', String(balance));
  }, [balance]);

  useEffect(() => {
    localStorage.setItem('sl_deposits', JSON.stringify(deposits));
  }, [deposits]);

  // AI Roll & Move Effect
  useEffect(() => {
    if (!game || !game.active) return;
    const activePlayer = game.players[game.turn];
    if (activePlayer.isHuman) return;

    if (!game.rolled) {
      const timer = setTimeout(() => {
        rollDiceForCurrentTurn(activePlayer);
      }, 750);
      return () => clearTimeout(timer);
    }

    const timer = setTimeout(() => {
      performAiMove(activePlayer);
    }, 650);
    return () => clearTimeout(timer);
  }, [game]);

  function pushBanter(speaker, text) {
    setBanter({ speaker, text });
  }

  function potentialPot() {
    return Math.floor(stake * playerCount * 0.9);
  }

  function handleModeChange(nextMode) {
    setMode(nextMode);
    if (nextMode === 'friend') {
      setRoomCode('SL-' + Math.floor(1000 + Math.random() * 9000));
    }
  }

  function startMatch() {
    if (mode === 'tournament') {
      if (balance < stake) {
        alert(`Insufficient balance. You need ₦${stake.toLocaleString()} to join this Cash Arena.`);
        setTab('wallet');
        return;
      }
      setBalance((b) => b - stake);
    }

    const order = playerCount === 2 ? [0, 1] : playerCount === 3 ? [0, 2, 1] : [0, 2, 1, 3];
    const players = order.map((cfgIdx, idx) => {
      const cfg = PLAYER_CONFIGS[cfgIdx];
      const isHuman = idx === 0 || mode === 'friend';
      return {
        ...cfg,
        name: mode === 'friend' && idx > 0 ? `Friend ${idx + 1}` : cfg.name,
        isHuman,
        tokens: [-1, -1, -1, -1]
      };
    });

    setWinnerInfo(null);
    setGame({
      players,
      turn: 0,
      dice: [6, 6],
      used: [true, true],
      selectedDie: 0,
      rolled: false,
      consecutiveDoubles: 0,
      pot: mode === 'tournament' ? Math.floor(stake * playerCount * 0.9) : 0,
      active: true
    });
    setTab('arena');
    pushBanter(
      'Arena Host',
      `Match live! ${winType === 'quick' ? 'First to bring 2 seeds home wins.' : 'Bring all 4 seeds home to win.'}`
    );
  }

  function advanceTurn(currentGame, bonusRoll) {
    const nextTurnIdx = bonusRoll
      ? currentGame.turn
      : (currentGame.turn + 1) % currentGame.players.length;

    return {
      ...currentGame,
      turn: nextTurnIdx,
      rolled: false,
      used: [true, true],
      consecutiveDoubles: bonusRoll ? currentGame.consecutiveDoubles : 0
    };
  }

  function rollDiceForCurrentTurn(player) {
    setRolling(true);
    playTone(420, 'square', 0.08);

    setTimeout(() => {
      const d1 = Math.floor(Math.random() * 6) + 1;
      const d2 = Math.floor(Math.random() * 6) + 1;
      setRolling(false);

      setGame((prev) => {
        if (!prev || !prev.active) return prev;
        const isDoubleSix = d1 === 6 && d2 === 6;
        const nextDoubles = isDoubleSix ? prev.consecutiveDoubles + 1 : 0;

        if (nextDoubles >= 3) {
          pushBanter(player.name, 'Three Double-6s in a row! Turn forfeited.');
          return advanceTurn(prev, false);
        }

        if (d1 === 6 || d2 === 6) {
          pushBanter(player.name, pickRandom(NAIJA_BANTER.roll6));
        }

        const p = prev.players[prev.turn];
        const m0 = getPlayableTokens(p, d1);
        const m1 = getPlayableTokens(p, d2);
        let chosenDie = 0;
        if (m0.length === 0 && m1.length > 0) chosenDie = 1;

        const updated = {
          ...prev,
          dice: [d1, d2],
          used: [false, false],
          selectedDie: chosenDie,
          rolled: true,
          consecutiveDoubles: nextDoubles
        };

        if (m0.length === 0 && m1.length === 0) {
          pushBanter(player.name, 'No valid moves on either die. Passing turn.');
          return advanceTurn(updated, isDoubleSix);
        }

        return updated;
      });
    }, 360);
  }

  function applyMove(prevGame, tokenIdx, stepsToMove, dieIndicesToMarkUsed) {
    const players = prevGame.players.map((p, idx) =>
      idx === prevGame.turn ? { ...p, tokens: [...p.tokens] } : { ...p, tokens: [...p.tokens] }
    );
    const mover = players[prevGame.turn];
    const curSteps = mover.tokens[tokenIdx];
    const nextSteps = curSteps === -1 && stepsToMove === 6 ? 0 : curSteps + stepsToMove;
    mover.tokens[tokenIdx] = nextSteps;

    let captured = false;
    if (nextSteps >= 0 && nextSteps <= 50) {
      const globalIdx = (mover.startIdx + nextSteps) % 52;
      if (!SAFE_INDICES.includes(globalIdx)) {
        players.forEach((opp, oppIdx) => {
          if (oppIdx === prevGame.turn) return;
          opp.tokens = opp.tokens.map((oppSteps) => {
            if (oppSteps >= 0 && oppSteps <= 50) {
              const oppGlobal = (opp.startIdx + oppSteps) % 52;
              if (oppGlobal === globalIdx) {
                captured = true;
                return -1;
              }
            }
            return oppSteps;
          });
        });
      }
    }

    if (captured) {
      playTone(220, 'sawtooth', 0.25);
      pushBanter(mover.name, pickRandom(NAIJA_BANTER.capture));
    } else if (nextSteps === 56) {
      playTone(760, 'triangle', 0.22);
      pushBanter(mover.name, 'Seed entered home safely!');
    } else {
      playTone(500, 'sine', 0.1);
    }

    const finishedCount = mover.tokens.filter((s) => s === 56).length;
    const goalCount = winType === 'quick' ? 2 : 4;
    if (finishedCount >= goalCount) {
      const wonByHuman = mover.id === 0;
      if (prevGame.pot > 0 && wonByHuman) {
        setBalance((b) => b + prevGame.pot);
      }
      setWinnerInfo({
        winnerName: mover.name,
        wonByHuman,
        pot: prevGame.pot
      });
      playTone(880, 'triangle', 0.35);
      return { ...prevGame, players, active: false };
    }

    const nextUsed = [...prevGame.used];
    dieIndicesToMarkUsed.forEach((dIdx) => {
      nextUsed[dIdx] = true;
    });

    if (captured) {
      return {
        ...prevGame,
        players,
        used: [true, true],
        rolled: false
      };
    }

    const remainingDie = !nextUsed[0] ? 0 : !nextUsed[1] ? 1 : -1;
    if (remainingDie !== -1) {
      const remMoves = getPlayableTokens(mover, prevGame.dice[remainingDie]);
      if (remMoves.length > 0) {
        return {
          ...prevGame,
          players,
          used: nextUsed,
          selectedDie: remainingDie
        };
      }
    }

    const isDoubleSix = prevGame.dice[0] === 6 && prevGame.dice[1] === 6;
    return advanceTurn({ ...prevGame, players, used: [true, true] }, isDoubleSix);
  }

  function performAiMove(aiPlayer) {
    setGame((prev) => {
      if (!prev || !prev.active) return prev;
      const dieIdx = !prev.used[0] ? 0 : 1;
      const dieVal = prev.dice[dieIdx];
      const playable = getPlayableTokens(aiPlayer, dieVal);
      if (playable.length === 0) {
        const nextUsed = [...prev.used];
        nextUsed[dieIdx] = true;
        if (!nextUsed[0] || !nextUsed[1]) {
          return { ...prev, used: nextUsed, selectedDie: !nextUsed[0] ? 0 : 1 };
        }
        return advanceTurn(prev, prev.dice[0] === 6 && prev.dice[1] === 6);
      }

      let bestToken = playable[0];
      let bestScore = -999;
      playable.forEach((tokIdx) => {
        const s = aiPlayer.tokens[tokIdx];
        const nextS = s === -1 ? 0 : s + dieVal;
        let score = nextS * 0.5;
        if (nextS === 56) score += 100;
        if (s === -1) score += 60;
        if (nextS >= 0 && nextS <= 50) {
          const gIdx = (aiPlayer.startIdx + nextS) % 52;
          if (SAFE_INDICES.includes(gIdx)) score += 30;
          prev.players.forEach((opp, oIdx) => {
            if (oIdx !== prev.turn) {
              opp.tokens.forEach((os) => {
                if (os >= 0 && os <= 50 && ((opp.startIdx + os) % 52) === gIdx && !SAFE_INDICES.includes(gIdx)) {
                  score += 150;
                }
              });
            }
          });
        }
        if (score > bestScore) {
          bestScore = score;
          bestToken = tokIdx;
        }
      });

      if (Math.random() < 0.3) {
        pushBanter(aiPlayer.name, pickRandom(NAIJA_BANTER.aiTurn));
      }
      return applyMove(prev, bestToken, dieVal, [dieIdx]);
    });
  }

  function handleHumanTokenClick(pIdx, tokenIdx) {
    if (!game || !game.active || !game.rolled || pIdx !== game.turn) return;
    const player = game.players[pIdx];
    if (!player.isHuman) return;
    const dieIdx = game.selectedDie;
    if (game.used[dieIdx]) return;
    const dieVal = game.dice[dieIdx];
    if (!canTokenMove(player.tokens[tokenIdx], dieVal)) return;

    setGame((prev) => applyMove(prev, tokenIdx, dieVal, [dieIdx]));
  }

  function handleCombinedMove() {
    if (!game || !game.active || !game.rolled || game.used[0] || game.used[1]) return;
    const player = game.players[game.turn];
    if (!player.isHuman) return;
    const total = game.dice[0] + game.dice[1];
    const tokIdx = player.tokens.findIndex((s) => s >= 0 && s + total <= 56);
    if (tokIdx === -1) return;

    setGame((prev) => applyMove(prev, tokIdx, total, [0, 1]));
  }

  async function handleDepositSubmit(e) {
    e.preventDefault();
    const amt = parseInt(depositAmount, 10);
    if (!amt || amt < 100) {
      alert('Enter the exact Naira amount (minimum ₦100).');
      return;
    }
    if (!depositSender.trim()) {
      alert('Enter your sender name or transfer reference.');
      return;
    }

    const entry = {
      id: 'DEP-' + Date.now().toString().slice(-6),
      player_id: playerId,
      amount: amt,
      sender_name: depositSender.trim(),
      status: 'pending',
      created_at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setDeposits((prev) => [entry, ...prev]);
    setDepositAmount('');
    setDepositSender('');

    try {
      await supabase.from('deposits').insert([{
        player_id: entry.player_id,
        amount: entry.amount,
        sender_name: entry.sender_name,
        status: 'pending'
      }]);
    } catch {
      // Local state still records request if table is not created yet
    }

    alert(`Deposit request for ₦${amt.toLocaleString()} submitted for moderator approval.`);
  }

  function handleUnlockModerator(e) {
    e.preventDefault();
    if (modCodeInput.trim() === MODERATOR_ACCESS_CODE) {
      setModUnlocked(true);
      setModCodeInput('');
      playTone(660, 'triangle', 0.15);
    } else {
      playTone(180, 'sawtooth', 0.25);
      alert('Invalid Moderator Access Code.');
    }
  }

  async function handleApproveDeposit(id) {
    const target = deposits.find((d) => d.id === id);
    if (!target || target.status !== 'pending') return;

    setDeposits((prev) => prev.map((d) => (d.id === id ? { ...d, status: 'approved' } : d)));
    if (target.player_id === playerId) {
      setBalance((b) => b + target.amount);
    }
    playTone(780, 'sine', 0.2);

    try {
      await supabase.from('deposits').update({ status: 'approved' }).eq('sender_name', target.sender_name);
    } catch {
      // Ignore network fallback error
    }
  }

  function handleRejectDeposit(id) {
    setDeposits((prev) => prev.map((d) => (d.id === id ? { ...d, status: 'rejected' } : d)));
  }

  // Build 15x15 board token map
  const cellTokens = {};
  if (game) {
    const curPlayer = game.players[game.turn];
    const activeDieVal = game.rolled && !game.used[game.selectedDie] ? game.dice[game.selectedDie] : null;
    game.players.forEach((p, pIdx) => {
      p.tokens.forEach((steps, tIdx) => {
        const [r, c] = getTokenCoords(p, steps, tIdx);
        const key = `${r}-${c}`;
        if (!cellTokens[key]) cellTokens[key] = [];
        const playable =
          game.active && pIdx === game.turn && p.isHuman && activeDieVal !== null && canTokenMove(steps, activeDieVal);
        cellTokens[key].push({ pIdx, tIdx, bg: p.bg, playable });
      });
    });
  }

  const currentPlayer = game ? game.players[game.turn] : null;
  const canCombineNow =
    Boolean(game && game.active && game.rolled && currentPlayer?.isHuman && !game.used[0] && !game.used[1]) &&
    Boolean(currentPlayer?.tokens.some((s) => s >= 0 && s + game.dice[0] + game.dice[1] <= 56));

  return (
    <div className="min-h-screen bg-[#05150f] text-slate-100 pb-20">
      <header className="sticky top-0 z-30 bg-[#04100b]/90 backdrop-blur border-b border-amber-400/20 px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="font-extrabold text-base tracking-tight">
            SMART <span className="text-amber-400">LUDO</span>
          </h1>
          <p className="text-[10px] text-emerald-400 uppercase font-semibold">Double-Dice Naija Arena</p>
        </div>
        <button
          type="button"
          onClick={() => setTab('wallet')}
          className="px-3 py-1.5 rounded-full bg-emerald-950 border border-amber-400/30 text-xs font-extrabold text-amber-400"
        >
          ₦{balance.toLocaleString()} +
        </button>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-4">
        {tab === 'lobby' && (
          <div className="space-y-4 rounded-2xl bg-emerald-950/50 border border-amber-400/20 p-4">
            <div className="flex justify-between items-center">
              <h2 className="font-extrabold text-base text-amber-400">Match Setup</h2>
              <span className="text-xs font-mono text-emerald-400">#{playerId}</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'tournament', label: 'Cash Arena' },
                { id: 'friend', label: 'Friend Match' },
                { id: 'offline', label: 'Offline AI' }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeChange(m.id)}
                  className={`py-2.5 px-2 rounded-xl text-xs font-bold border ${
                    mode === m.id
                      ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[2, 3, 4].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setPlayerCount(cnt)}
                  className={`py-2 rounded-lg text-xs font-bold border ${
                    playerCount === cnt
                      ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  {cnt} Players
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setWinType('quick')}
                className={`py-2 rounded-lg text-xs font-bold border ${
                  winType === 'quick'
                    ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                    : 'border-white/10 bg-white/5 text-slate-300'
                }`}
              >
                Quick (2 Seeds Home)
              </button>
              <button
                type="button"
                onClick={() => setWinType('classic')}
                className={`py-2 rounded-lg text-xs font-bold border ${
                  winType === 'classic'
                    ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                    : 'border-white/10 bg-white/5 text-slate-300'
                }`}
              >
                Classic (4 Seeds Home)
              </button>
            </div>

            {mode === 'tournament' && (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-2">
                  {[500, 1000, 2500, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setStake(amt)}
                      className={`py-2 rounded-lg text-xs font-extrabold border ${
                        stake === amt
                          ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                          : 'border-white/10 bg-white/5 text-slate-300'
                      }`}
                    >
                      ₦{amt.toLocaleString()}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-emerald-400 font-bold">
                  Winner Payout (90% Pot): ₦{potentialPot().toLocaleString()}
                </p>
              </div>
            )}

            {mode === 'friend' && (
              <div className="p-3 rounded-xl bg-black/40 border border-white/10 flex justify-between items-center text-xs">
                <span className="text-slate-300">Room Code:</span>
                <span className="font-mono font-extrabold text-amber-400">{roomCode}</span>
              </div>
            )}

            <button
              type="button"
              onClick={startMatch}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-600 text-slate-950 font-extrabold text-sm"
            >
              Start Double-Dice Match
            </button>
          </div>
        )}

        {tab === 'arena' && game && (
          <div className="space-y-3">
            <div className="rounded-xl bg-emerald-950/60 border-l-4 border-amber-400 p-2.5 text-xs">
              <p className="font-bold text-amber-300">{banter.speaker}</p>
              <p className="text-slate-100">{banter.text}</p>
            </div>

            <div className="aspect-square w-full max-w-[420px] mx-auto grid grid-cols-15 grid-rows-15 border-2 border-amber-400 rounded-xl overflow-hidden bg-slate-50">
              {Array.from({ length: 15 }).map((_, r) =>
                Array.from({ length: 15 }).map((__, c) => {
                  let bg = 'bg-slate-50';
                  if (r < 6 && c < 6) bg = 'bg-red-500';
                  else if (r < 6 && c > 8) bg = 'bg-emerald-500';
                  else if (r > 8 && c < 6) bg = 'bg-blue-500';
                  else if (r > 8 && c > 8) bg = 'bg-yellow-400';
                  else if (r >= 6 && r <= 8 && c >= 6 && c <= 8) bg = 'bg-slate-900';
                  else if ((r === 7 && c >= 1 && c <= 5) || (r === 6 && c === 1)) bg = 'bg-red-400';
                  else if ((c === 7 && r >= 1 && r <= 5) || (r === 1 && c === 8)) bg = 'bg-emerald-400';
                  else if ((r === 7 && c >= 9 && c <= 13) || (r === 8 && c === 13)) bg = 'bg-yellow-300';
                  else if ((c === 7 && r >= 9 && r <= 13) || (r === 13 && c === 6)) bg = 'bg-blue-400';

                  if (
                    (r >= 1 && r <= 4 && c >= 1 && c <= 4) ||
                    (r >= 1 && r <= 4 && c >= 10 && c <= 13) ||
                    (r >= 10 && r <= 13 && c >= 1 && c <= 4) ||
                    (r >= 10 && r <= 13 && c >= 10 && c <= 13)
                  ) {
                    bg = 'bg-white';
                  }

                  const here = cellTokens[`${r}-${c}`] || [];
                  const top = here[here.length - 1];

                  return (
                    <div key={`${r}-${c}`} className={`border border-slate-900/15 flex items-center justify-center ${bg}`}>
                      {top && (
                        <button
                          type="button"
                          onClick={() => handleHumanTokenClick(top.pIdx, top.tIdx)}
                          className={`w-[78%] h-[78%] rounded-full border-2 border-white ${top.bg} ${
                            top.playable ? 'ring-2 ring-amber-300 animate-pulse cursor-pointer' : ''
                          }`}
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="rounded-2xl bg-emerald-950/60 border border-amber-400/20 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Turn</p>
                  <p className={`text-sm font-extrabold ${currentPlayer?.text}`}>{currentPlayer?.name}</p>
                </div>
                <div className="flex gap-3">
                  <DieFace
                    value={game.dice[0]}
                    selected={game.selectedDie === 0}
                    used={game.used[0]}
                    rolling={rolling}
                    onClick={() => setGame((g) => ({ ...g, selectedDie: 0 }))}
                  />
                  <DieFace
                    value={game.dice[1]}
                    selected={game.selectedDie === 1}
                    used={game.used[1]}
                    rolling={rolling}
                    onClick={() => setGame((g) => ({ ...g, selectedDie: 1 }))}
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!currentPlayer?.isHuman || game.rolled || rolling || !game.active}
                  onClick={() => rollDiceForCurrentTurn(currentPlayer)}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-600 text-slate-950 font-extrabold text-xs disabled:opacity-40"
                >
                  Roll Double Dice
                </button>
                {canCombineNow && (
                  <button
                    type="button"
                    onClick={handleCombinedMove}
                    className="px-3 py-3 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs"
                  >
                    Move {game.dice[0] + game.dice[1]}
                  </button>
                )}
              </div>
            </div>

            {winnerInfo && (
              <div className="rounded-2xl bg-slate-950 border-2 border-amber-400 p-4 text-center space-y-2">
                <h3 className="text-lg font-extrabold text-amber-400">
                  {winnerInfo.wonByHuman ? 'YOU WON!' : `${winnerInfo.winnerName} WON!`}
                </h3>
                {winnerInfo.pot > 0 && winnerInfo.wonByHuman && (
                  <p className="text-sm font-bold text-emerald-400">
                    +₦{winnerInfo.pot.toLocaleString()} added to wallet
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setTab('lobby')}
                  className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs"
                >
                  Back to Lobby
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'wallet' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-emerald-950/60 border border-amber-400/20 p-4 space-y-2 text-xs">
              <p className="text-amber-400 font-extrabold uppercase">Exact-Amount PalmPay Deposit</p>
              <p>Bank: <strong>{PALMPAY_ACCOUNT.bank}</strong></p>
              <p>Account Number: <strong className="font-mono text-amber-300">{PALMPAY_ACCOUNT.number}</strong></p>
              <p>Account Name: <strong className="text-emerald-400">{PALMPAY_ACCOUNT.name}</strong></p>
            </div>

            <form onSubmit={handleDepositSubmit} className="rounded-2xl bg-emerald-950/50 border border-white/10 p-4 space-y-3">
              <input
                type="number"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                placeholder="Exact amount sent (e.g. 1000)"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm"
              />
              <input
                type="text"
                value={depositSender}
                onChange={(e) => setDepositSender(e.target.value)}
                placeholder="Sender name or transfer reference"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm"
              />
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-600 text-slate-950 font-extrabold text-xs"
              >
                Submit Deposit for Moderator Approval
              </button>
            </form>

            <div className="space-y-2">
              {deposits.map((d) => (
                <div key={d.id} className="rounded-xl bg-white/5 p-3 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-bold">₦{d.amount.toLocaleString()} • {d.sender_name}</p>
                    <p className="text-[10px] text-slate-400">{d.id} • {d.created_at}</p>
                  </div>
                  <span className="uppercase font-bold text-amber-300">{d.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'moderator' && (
          <div className="space-y-4">
            {!modUnlocked ? (
              <form onSubmit={handleUnlockModerator} className="rounded-2xl bg-emerald-950/60 border border-amber-400/30 p-5 text-center space-y-3">
                <h3 className="font-extrabold text-base text-white">Moderator Access Code Required</h3>
                <input
                  type="password"
                  value={modCodeInput}
                  onChange={(e) => setModCodeInput(e.target.value)}
                  placeholder="Enter access code"
                  className="w-full max-w-xs mx-auto block px-3 py-2.5 rounded-xl bg-slate-950 border border-amber-400/40 text-center text-sm"
                />
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs"
                >
                  Unlock Moderator Desk
                </button>
              </form>
            ) : (
              <div className="space-y-2.5">
                <div className="flex justify-between items-center">
                  <h3 className="font-extrabold text-sm text-emerald-400">Pending & Processed Deposits</h3>
                  <button
                    type="button"
                    onClick={() => setModUnlocked(false)}
                    className="text-xs text-rose-400 font-bold"
                  >
                    Lock
                  </button>
                </div>
                {deposits.length === 0 ? (
                  <p className="text-xs text-slate-400">No deposit requests found.</p>
                ) : (
                  deposits.map((d) => (
                    <div key={d.id} className="rounded-xl bg-emerald-950/60 border border-white/10 p-3 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="font-extrabold text-sm">₦{d.amount.toLocaleString()}</span>
                        <span className="uppercase font-bold text-amber-300">{d.status}</span>
                      </div>
                      <p className="text-slate-300">Player: {d.player_id} • Sender: {d.sender_name}</p>
                      {d.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleApproveDeposit(d.id)}
                            className="flex-1 py-2 rounded-lg bg-emerald-400 text-slate-950 font-extrabold"
                          >
                            Approve & Credit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectDeposit(d.id)}
                            className="flex-1 py-2 rounded-lg bg-rose-500/20 text-rose-300 font-bold"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 inset-x-0 bg-[#04100b]/95 border-t border-white/10">
        <div className="max-w-lg mx-auto grid grid-cols-4 py-2 text-xs font-bold">
          {[
            { id: 'lobby', label: 'Lobby' },
            { id: 'arena', label: 'Arena' },
            { id: 'wallet', label: 'Wallet' },
            { id: 'moderator', label: 'Moderator' }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`py-1 ${tab === item.id ? 'text-amber-400' : 'text-slate-400'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
