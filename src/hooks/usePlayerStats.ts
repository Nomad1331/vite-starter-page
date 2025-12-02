import { useState, useEffect, useCallback } from "react";
import { storage, PlayerStats, calculateTotalXPForLevel, calculateXPForNextLevel } from "@/lib/storage";
import { toast } from "@/hooks/use-toast";

// Event emitter for level up animations
type LevelUpListener = (level: number, pointsEarned: number) => void;
const levelUpListeners: LevelUpListener[] = [];

export const onLevelUp = (listener: LevelUpListener) => {
  levelUpListeners.push(listener);
  return () => {
    const index = levelUpListeners.indexOf(listener);
    if (index > -1) levelUpListeners.splice(index, 1);
  };
};

const emitLevelUp = (level: number, pointsEarned: number) => {
  levelUpListeners.forEach(listener => listener(level, pointsEarned));
};

export const usePlayerStats = () => {
  const [stats, setStats] = useState<PlayerStats>(storage.getStats());

  useEffect(() => {
    storage.setStats(stats);
  }, [stats]);

  const addXP = (amount: number, source?: { type: "quest" | "habit" | "gate" | "streak" | "other"; description: string }) => {
    setStats((prev) => {
      const oldLevel = prev.level;
      const oldTotalXP = prev.totalXP;
      let newTotalXP = prev.totalXP + amount;
      let newLevel = prev.level;
      let newPoints = prev.availablePoints;
      let levelsGained = 0;

      // Prevent negative XP
      if (newTotalXP < 0) {
        newTotalXP = 0;
      }

      // Calculate new level based on total XP
      while (newTotalXP >= calculateTotalXPForLevel(newLevel + 1)) {
        newLevel += 1;
        newPoints += 5;
        levelsGained += 1;
      }

      // Show level up animation and toasts
      if (levelsGained > 0) {
        emitLevelUp(newLevel, levelsGained * 5);
        toast({
          title: "🎉 LEVEL UP!",
          description: `You are now Level ${newLevel}! +${levelsGained * 5} Stat Points`,
          duration: 5000,
        });
      }

      // Log XP history
      if (source) {
        storage.addXPHistoryEntry({
          source: source.type,
          amount,
          description: source.description,
          levelsGained,
          oldLevel,
          newLevel,
          oldTotalXP,
          newTotalXP,
        });
      }

      return {
        ...prev,
        xp: newTotalXP - calculateTotalXPForLevel(newLevel), // Current progress toward next level
        totalXP: newTotalXP,
        level: newLevel,
        availablePoints: newPoints,
        rank: getRank(newLevel),
      };
    });
  };

  const addGold = (amount: number) => {
    setStats((prev) => ({ ...prev, gold: prev.gold + amount }));
  };

  const addCredits = (amount: number) => {
    setStats((prev) => ({ ...prev, credits: Math.max(0, prev.credits + amount) }));
  };

  const spendCredits = (amount: number): boolean => {
    if (stats.credits >= amount) {
      setStats((prev) => ({ ...prev, credits: prev.credits - amount }));
      return true;
    }
    return false;
  };

  const unlockCardFrame = (frameId: string, cost: number): boolean => {
    if (stats.credits >= cost && !stats.unlockedCardFrames?.includes(frameId)) {
      setStats((prev) => ({
        ...prev,
        credits: prev.credits - cost,
        unlockedCardFrames: [...(prev.unlockedCardFrames || ["default"]), frameId],
      }));
      return true;
    }
    return false;
  };

  const unlockClass = (classId: string) => {
    if (!stats.unlockedClasses?.includes(classId)) {
      setStats((prev) => ({
        ...prev,
        unlockedClasses: [...(prev.unlockedClasses || []), classId],
      }));
      return true;
    }
    return false;
  };

  const allocateStat = (stat: keyof PlayerStats, amount: number = 1) => {
    setStats((prev) => {
      if (prev.availablePoints < amount) return prev;
      return {
        ...prev,
        [stat]: (prev[stat] as number) + amount,
        availablePoints: prev.availablePoints - amount,
      };
    });
  };

  const getRank = (level: number): string => {
    if (level >= 100) return "S-Rank";
    if (level >= 75) return "A-Rank";
    if (level >= 50) return "B-Rank";
    if (level >= 25) return "C-Rank";
    if (level >= 6) return "D-Rank";
    return "E-Rank";
  };

  const getTotalPower = (): number => {
    return stats.strength + stats.agility + stats.intelligence + stats.vitality + stats.sense;
  };

  const getXPForNextLevel = (): number => {
    return calculateXPForNextLevel(stats.level);
  };

  const getCurrentLevelXP = (): number => {
    return stats.totalXP - calculateTotalXPForLevel(stats.level);
  };

  const applyGatePenalty = () => {
    setStats((prev) => {
      // Calculate penalties
      const creditsLoss = Math.round(prev.credits * 0.1);
      const xpLoss = Math.round(prev.totalXP * 0.1);
      let newTotalXP = Math.max(0, prev.totalXP - xpLoss);
      
      // Calculate new level after XP loss
      let newLevel = prev.level;
      while (newLevel > 1 && newTotalXP < calculateTotalXPForLevel(newLevel)) {
        newLevel -= 1;
      }
      
      // Apply level demotion (additional -1 level)
      newLevel = Math.max(1, newLevel - 1);
      
      // Cap totalXP to prevent overflow after demotion
      // User should have at most (XP for next level - 1)
      const maxAllowedXP = calculateTotalXPForLevel(newLevel + 1) - 1;
      newTotalXP = Math.min(newTotalXP, maxAllowedXP);
      
      // Apply stat penalties (-5 each)
      const newStrength = Math.max(10, prev.strength - 5);
      const newAgility = Math.max(10, prev.agility - 5);
      const newIntelligence = Math.max(10, prev.intelligence - 5);
      const newVitality = Math.max(10, prev.vitality - 5);
      const newSense = Math.max(10, prev.sense - 5);
      
      return {
        ...prev,
        credits: Math.max(0, prev.credits - creditsLoss),
        totalXP: newTotalXP,
        xp: newTotalXP - calculateTotalXPForLevel(newLevel),
        level: newLevel,
        strength: newStrength,
        agility: newAgility,
        intelligence: newIntelligence,
        vitality: newVitality,
        sense: newSense,
        rank: getRank(newLevel),
      };
    });
  };

  return {
    stats,
    addXP,
    addGold,
    addCredits,
    spendCredits,
    unlockCardFrame,
    unlockClass,
    allocateStat,
    getTotalPower,
    getXPForNextLevel,
    getCurrentLevelXP,
    applyGatePenalty,
  };
};
