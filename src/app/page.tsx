"use client";

import { useState, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { RotateCcw, Upload, X, Check, Star, Shield } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type Action = "ban" | "pick" | "none";
type TeamId = 1 | 2;
type BestOf = 1 | 2 | 3 | 5;

interface MapState {
  action: Action;
  team: TeamId | 0;
}

interface TeamInfo {
  name: string;
  logo: string | null;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MAPS = [
  { id: "inferno", name: "Inferno", color: "#7a4020" },
  { id: "dust2", name: "Dust 2", color: "#8a6030" },
  { id: "mirage", name: "Mirage", color: "#506080" },
  { id: "nuke", name: "Nuke", color: "#405060" },
  { id: "overpass", name: "Overpass", color: "#2d5040" },
  { id: "ancient", name: "Ancient", color: "#506040" },
  { id: "anubis", name: "Anubis", color: "#604030" },
] as const;

type MapId = (typeof MAPS)[number]["id"];

/**
 * Best-of mode → how many bans/picks each team gets before a decider.
 * Format: array of { team, action } describing the veto order.
 * BO1: 3 bans each → decider
 * BO2: 1 ban each → 1 pick each → decider (rare format)
 * BO3: 2 bans each → 1 pick each → decider
 * BO5: 1 ban each → 2 picks each → decider
 */
const VETO_SEQUENCES: Record<
  BestOf,
  { team: TeamId; action: Exclude<Action, "none"> }[]
> = {
  1: [
    { team: 1, action: "ban" },
    { team: 2, action: "ban" },
    { team: 1, action: "ban" },
    { team: 2, action: "ban" },
    { team: 1, action: "ban" },
    { team: 2, action: "ban" },
    // map 7 = decider
  ],
  2: [
    { team: 1, action: "ban" },
    { team: 2, action: "ban" },
    { team: 1, action: "pick" },
    { team: 2, action: "pick" },
    { team: 1, action: "ban" },
    { team: 2, action: "ban" },
    // map 7 = decider
  ],
  3: [
    { team: 1, action: "ban" },
    { team: 2, action: "ban" },
    { team: 1, action: "pick" },
    { team: 2, action: "pick" },
    { team: 1, action: "ban" },
    { team: 2, action: "ban" },
    // map 7 = decider
  ],
  5: [
    { team: 1, action: "ban" },
    { team: 2, action: "ban" },
    { team: 1, action: "pick" },
    { team: 2, action: "pick" },
    { team: 1, action: "pick" },
    { team: 2, action: "pick" },
    // map 7 = decider
  ],
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function TeamLogoUpload({
  team,
  info,
  onChange,
}: {
  team: TeamId;
  info: TeamInfo;
  onChange: (field: "name" | "logo", value: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) onChange("logo", ev.target.result as string);
    };
    reader.readAsDataURL(file);
  };

  const side = team === 1 ? "T" : "CT";

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Logo circle */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => fileRef.current?.click()}
        className="relative w-20 h-20 rounded-full border-2 border-dashed border-zinc-700 bg-zinc-900 flex items-center justify-center overflow-hidden group transition-colors hover:border-zinc-500"
      >
        {info.logo ? (
          <>
            <img
              src={info.logo}
              alt={info.name}
              className="w-full h-full object-contain rounded-full"
            />
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-full">
              <Upload className="w-5 h-5 text-white" />
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-1">
            <Upload className="w-5 h-5 text-zinc-600" />
            <span className="text-[10px] text-zinc-600 tracking-wider">
              {side}
            </span>
          </div>
        )}
      </motion.button>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFile}
      />

      {/* Name input */}
      <input
        value={info.name}
        onChange={(e) => onChange("name", e.target.value)}
        maxLength={20}
        placeholder={`Team ${team}`}
        className="bg-zinc-900 border border-zinc-800 rounded-md text-center text-sm text-white w-32 px-2 py-1.5 outline-none focus:border-zinc-600 transition-colors placeholder:text-zinc-600"
      />
    </div>
  );
}

interface MapCardProps {
  mapId: MapId;
  mapName: string;
  mapColor: string;
  mapState: MapState;
  isDecider: boolean;
  nextStep: { team: TeamId; action: Exclude<Action, "none"> } | null;
  teams: { 1: TeamInfo; 2: TeamInfo };
  onClick: () => void;
}

function MapCard({
  mapId,
  mapName,
  mapColor,
  mapState,
  isDecider,
  nextStep,
  teams,
  onClick,
}: MapCardProps) {
  const { action, team } = mapState;
  const isActioned = action !== "none";
  const teamInfo = team !== 0 ? teams[team as TeamId] : null;

  const borderColor = isDecider
    ? "border-amber-500"
    : action === "ban"
      ? "border-red-600"
      : action === "pick"
        ? "border-emerald-500"
        : "border-zinc-800 hover:border-zinc-600";

  const overlayColor =
    action === "ban"
      ? "bg-red-900/80"
      : action === "pick"
        ? "bg-emerald-900/60"
        : isDecider
          ? "bg-amber-900/60"
          : "";

  const canClick = !isActioned && !isDecider && nextStep !== null;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      onClick={canClick ? onClick : undefined}
      className={cn(
        "relative rounded-xl border-2 overflow-hidden flex flex-col cursor-default select-none",
        "transition-colors duration-200",
        borderColor,
        canClick && "cursor-pointer hover:brightness-110",
        !isActioned && !isDecider && !canClick && "opacity-40",
      )}
      style={{ aspectRatio: "9/16" }}
    >
      {/* Map background */}
      <div
        className="flex-1 flex items-center justify-center"
        style={{ background: mapColor }}
      >
        <span className="text-[11px] text-white/30 tracking-[3px] uppercase font-medium">
          {mapId}
        </span>
      </div>

      {/* Overlay for banned/picked/decider */}
      <AnimatePresence>
        {(isActioned || isDecider) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className={cn(
              "absolute inset-0 flex flex-col items-center justify-center gap-2",
              overlayColor,
            )}
          >
            {/* Action icon */}
            <motion.div
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{
                type: "spring",
                stiffness: 300,
                damping: 20,
                delay: 0.05,
              }}
            >
              {action === "ban" && (
                <div className="w-10 h-10 rounded-full bg-red-600 flex items-center justify-center">
                  <X className="w-6 h-6 text-white" strokeWidth={3} />
                </div>
              )}
              {action === "pick" && (
                <div className="w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center">
                  <Check className="w-6 h-6 text-white" strokeWidth={3} />
                </div>
              )}
              {isDecider && (
                <div className="w-10 h-10 rounded-full bg-amber-500 flex items-center justify-center">
                  <Star className="w-6 h-6 text-white fill-white" />
                </div>
              )}
            </motion.div>

            {/* Team logo / name */}
            {teamInfo && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="flex flex-col items-center gap-1"
              >
                {teamInfo.logo && (
                  <img
                    src={teamInfo.logo}
                    alt={teamInfo.name}
                    className="w-7 h-7 object-contain"
                  />
                )}
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <div className="bg-zinc-950/90 px-2 py-2 flex flex-col items-center gap-0.5">
        <span className="text-[11px] font-semibold tracking-widest uppercase text-zinc-200">
          {mapName}
        </span>

        <AnimatePresence mode="wait">
          {isDecider ? (
            <motion.span
              key="decider"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[9px] tracking-widest uppercase text-amber-400 font-medium"
            >
              Decider
            </motion.span>
          ) : action !== "none" ? (
            <motion.span
              key="action"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "text-[9px] tracking-widest uppercase font-medium",
                action === "ban" ? "text-red-400" : "text-emerald-400",
              )}
            >
              {action === "ban" ? "Ban" : "Pick"} ·{" "}
              {teamInfo?.name || `T${team}`}
            </motion.span>
          ) : (
            <motion.span
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[9px] tracking-widest uppercase text-zinc-600"
            >
              &nbsp;
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function MapVeto() {
  const [bestOf, setBestOf] = useState<BestOf>(3);
  const [teams, setTeams] = useState<{ 1: TeamInfo; 2: TeamInfo }>({
    1: { name: "Team 1", logo: null },
    2: { name: "Team 2", logo: null },
  });
  const [mapStates, setMapStates] = useState<Record<MapId, MapState>>(
    () =>
      Object.fromEntries(
        MAPS.map((m) => [m.id, { action: "none", team: 0 }]),
      ) as Record<MapId, MapState>,
  );

  const sequence = VETO_SEQUENCES[bestOf];
  const actionedCount = Object.values(mapStates).filter(
    (s) => s.action !== "none",
  ).length;
  const nextStep =
    actionedCount < sequence.length ? sequence[actionedCount] : null;

  const remainingMaps = MAPS.filter((m) => mapStates[m.id].action === "none");
  const isDeciderMap = (mapId: MapId) =>
    actionedCount >= sequence.length &&
    remainingMaps.length === 1 &&
    remainingMaps[0].id === mapId;

  const handleMapClick = useCallback(
    (mapId: MapId) => {
      if (!nextStep) return;
      setMapStates((prev) => ({
        ...prev,
        [mapId]: { action: nextStep.action, team: nextStep.team },
      }));
    },
    [nextStep],
  );

  const handleUndo = useCallback(() => {
    const actioned = MAPS.filter((m) => mapStates[m.id].action !== "none");
    if (actioned.length === 0) return;
    // find last actioned in sequence order
    const lastMapId = actioned[actioned.length - 1].id;
    setMapStates((prev) => ({
      ...prev,
      [lastMapId]: { action: "none", team: 0 },
    }));
  }, [mapStates]);

  const handleReset = useCallback(() => {
    setMapStates(
      Object.fromEntries(
        MAPS.map((m) => [m.id, { action: "none", team: 0 }]),
      ) as Record<MapId, MapState>,
    );
  }, []);

  const updateTeam = (team: TeamId, field: "name" | "logo", value: string) => {
    setTeams((prev) => ({
      ...prev,
      [team]: { ...prev[team], [field]: value },
    }));
  };

  const stepLabel = nextStep
    ? `${teams[nextStep.team].name} · ${nextStep.action === "ban" ? "Banning" : "Picking"}`
    : actionedCount >= sequence.length
      ? "Veto Complete"
      : "";

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-6 font-sans">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-8"
      >
        <p className="text-[10px] tracking-[5px] uppercase text-zinc-600 mb-1">
          Counter-Strike 2
        </p>
        <h1 className="text-2xl font-semibold tracking-[4px] uppercase text-white">
          Map Veto
        </h1>
      </motion.div>

      {/* Best-of selector */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
        className="flex items-center justify-center gap-3 mb-8"
      >
        <span className="text-xs text-zinc-500 tracking-widest uppercase">
          Format
        </span>
        <div className="flex gap-1">
          {([1, 2, 3, 5] as BestOf[]).map((bo) => (
            <Button
              key={bo}
              variant={bestOf === bo ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setBestOf(bo);
                handleReset();
              }}
              className={cn(
                "text-xs tracking-widest h-8 px-3",
                bestOf === bo
                  ? "bg-white text-black hover:bg-zinc-200"
                  : "bg-transparent border-zinc-800 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300",
              )}
            >
              BO{bo}
            </Button>
          ))}
        </div>
      </motion.div>

      {/* Teams row */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="flex items-center justify-center gap-12 mb-8"
      >
        <TeamLogoUpload
          team={1}
          info={teams[1]}
          onChange={(f, v) => updateTeam(1, f, v)}
        />
        <div className="flex flex-col items-center gap-1">
          <Shield className="w-4 h-4 text-zinc-700" />
          <span className="text-zinc-700 text-sm font-medium">VS</span>
        </div>
        <TeamLogoUpload
          team={2}
          info={teams[2]}
          onChange={(f, v) => updateTeam(2, f, v)}
        />
      </motion.div>

      {/* Step indicator */}
      <AnimatePresence mode="wait">
        <motion.div
          key={stepLabel}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2 }}
          className="text-center mb-6 h-6"
        >
          {stepLabel && (
            <Badge
              variant="outline"
              className={cn(
                "text-[10px] tracking-[2px] uppercase border",
                nextStep?.action === "ban"
                  ? "border-red-800 text-red-400 bg-red-950/40"
                  : nextStep?.action === "pick"
                    ? "border-emerald-800 text-emerald-400 bg-emerald-950/40"
                    : "border-zinc-700 text-zinc-400",
              )}
            >
              {stepLabel}
            </Badge>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Maps grid */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
        className="grid grid-cols-7 gap-3 mb-8"
      >
        {MAPS.map((m) => (
          <MapCard
            key={m.id}
            mapId={m.id}
            mapName={m.name}
            mapColor={m.color}
            mapState={mapStates[m.id]}
            isDecider={isDeciderMap(m.id)}
            nextStep={nextStep}
            teams={teams}
            onClick={() => handleMapClick(m.id)}
          />
        ))}
      </motion.div>

      {/* Progress */}
      <div className="flex items-center gap-2 mb-6">
        {sequence.map((step, i) => {
          const done = i < actionedCount;
          return (
            <div key={i} className="flex-1 flex flex-col items-center gap-1">
              <motion.div
                initial={false}
                animate={{
                  background: done
                    ? step.action === "ban"
                      ? "#dc2626"
                      : "#10b981"
                    : i === actionedCount
                      ? "#52525b"
                      : "#27272a",
                }}
                transition={{ duration: 0.3 }}
                className="w-full h-1 rounded-full"
              />
              <span className="text-[9px] text-zinc-700 tracking-wider uppercase">
                {step.team === 1
                  ? teams[1].name.slice(0, 4)
                  : teams[2].name.slice(0, 4)}
              </span>
            </div>
          );
        })}
        {/* decider slot */}
        <div className="flex-1 flex flex-col items-center gap-1">
          <motion.div
            initial={false}
            animate={{
              background:
                actionedCount >= sequence.length ? "#f59e0b" : "#27272a",
            }}
            transition={{ duration: 0.3 }}
            className="w-full h-1 rounded-full"
          />
          <span className="text-[9px] text-zinc-700 tracking-wider uppercase">
            Dec
          </span>
        </div>
      </div>

      <Separator className="bg-zinc-900 mb-4" />

      {/* Action buttons */}
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleUndo}
            disabled={actionedCount === 0}
            className="bg-transparent border-zinc-800 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300 text-xs gap-1.5"
          >
            <RotateCcw className="w-3 h-3" />
            Undo
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="bg-transparent border-zinc-800 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300 text-xs"
          >
            Reset
          </Button>
        </div>

        <div className="flex gap-3 text-[10px] text-zinc-600 items-center tracking-wider uppercase">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-sm bg-red-700 inline-block" /> Ban
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-sm bg-emerald-700 inline-block" />{" "}
            Pick
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-sm bg-amber-600 inline-block" />{" "}
            Decider
          </span>
        </div>
      </div>
    </div>
  );
}
