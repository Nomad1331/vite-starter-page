import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/hooks/use-toast";
import { usePlayerStats } from "@/hooks/usePlayerStats";
import { Challenge, generateDailyChallenge, generateWeeklyChallenge } from "@/lib/challenges";
import { storage } from "@/lib/storage";
import { Trophy, Calendar, Target, Sparkles } from "lucide-react";

export const ChallengesPanel = () => {
  const { addXP, addGold, addCredits, stats } = usePlayerStats();
  const [challenges, setChallenges] = useState<Challenge[]>(() => {
    const stored = localStorage.getItem("soloLevelingChallenges");
    if (stored) {
      return JSON.parse(stored);
    }
    // Generate initial challenges
    return [generateDailyChallenge(), generateWeeklyChallenge()];
  });

  useEffect(() => {
    localStorage.setItem("soloLevelingChallenges", JSON.stringify(challenges));
  }, [challenges]);

  // Check and update challenge progress
  useEffect(() => {
    const updateProgress = () => {
      const quests = storage.getQuests();
      const habits = storage.getHabits();
      const streakData = storage.getStreak();
      const gates = storage.getGates();
      const today = new Date().toISOString().split("T")[0];

      setChallenges((prev) =>
        prev.map((challenge) => {
          if (challenge.status !== "active") return challenge;

          let current = 0;
          switch (challenge.requirement.type) {
            case "quest_count":
              if (challenge.type === "daily") {
                // For "Perfect Day" challenge with target -1, check if all quests are completed
                if (challenge.requirement.target === -1) {
                  const totalQuests = quests.length;
                  const completedQuests = quests.filter((q) => q.completed).length;
                  current = totalQuests > 0 && completedQuests === totalQuests ? totalQuests : completedQuests;
                  // Override target to match total
                  challenge.requirement.target = totalQuests > 0 ? totalQuests : 1;
                } else {
                  current = quests.filter((q) => q.completed).length;
                }
              } else {
                // Weekly: count quests from start date
                current = quests.filter((q) => q.completed).length; // Simplified for demo
              }
              break;
            case "streak":
              current = streakData.currentStreak;
              break;
            case "habit_completion":
              current = habits.filter((h) => h.completionGrid[today]).length;
              break;
            case "gate_clear":
              current = gates.filter((g) => g.status === "completed").length;
              break;
            case "total_xp":
              current = stats.totalXP;
              break;
          }

          const updated = { ...challenge, requirement: { ...challenge.requirement, current } };

          // Auto-complete if target reached
          if (current >= challenge.requirement.target && challenge.status === "active") {
            return { ...updated, status: "completed" as const, completedDate: new Date().toISOString() };
          }

          return updated;
        })
      );
    };

    updateProgress();
  }, [stats, challenges.length]);

  // Check for expired challenges
  useEffect(() => {
    const now = new Date();
    setChallenges((prev) =>
      prev.map((challenge) => {
        if (challenge.status === "active" && new Date(challenge.endDate) < now) {
          return { ...challenge, status: "expired" as const };
        }
        return challenge;
      })
    );

    // Generate new challenges if needed
    const hasActiveDaily = challenges.some((c) => c.type === "daily" && c.status === "active");
    const hasActiveWeekly = challenges.some((c) => c.type === "weekly" && c.status === "active");

    if (!hasActiveDaily) {
      setChallenges((prev) => [...prev, generateDailyChallenge()]);
    }
    if (!hasActiveWeekly) {
      setChallenges((prev) => [...prev, generateWeeklyChallenge()]);
    }
  }, [challenges]);

  const claimReward = (challengeId: string) => {
    const challenge = challenges.find((c) => c.id === challengeId);
    if (!challenge || challenge.status !== "completed") return;

    addXP(challenge.rewards.xp, {
      type: "other",
      description: `Challenge: ${challenge.name}`,
    });

    if (challenge.rewards.gold) addGold(challenge.rewards.gold);
    if (challenge.rewards.credits) addCredits(challenge.rewards.credits);
    if (challenge.rewards.gems) {
      // Add gems (implement addGems in usePlayerStats if needed)
      toast({
        title: "💎 Gems Earned!",
        description: `+${challenge.rewards.gems} Gems`,
      });
    }

    // Remove completed challenge
    setChallenges((prev) => prev.filter((c) => c.id !== challengeId));

    toast({
      title: "🏆 Challenge Completed!",
      description: `${challenge.name} rewards claimed!`,
      duration: 4000,
    });
  };

  const activeChallenges = challenges.filter((c) => c.status === "active" || c.status === "completed");

  return (
    <div className="space-y-6">
      <div className="mb-6">
        <h2 className="text-3xl font-bold text-primary font-cinzel mb-2" style={{ textShadow: "0 0 10px hsl(var(--neon-cyan) / 0.8)" }}>
          CHALLENGES
        </h2>
        <p className="text-muted-foreground">Complete special challenges for massive rewards</p>
      </div>

      {activeChallenges.length === 0 && (
        <Card className="p-8 text-center bg-muted/30">
          <Sparkles className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">No active challenges. Check back tomorrow!</p>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {activeChallenges.map((challenge) => {
          const progressPercent = Math.min(100, (challenge.requirement.current / challenge.requirement.target) * 100);
          const isCompleted = challenge.status === "completed";

          return (
            <Card
              key={challenge.id}
              className={`p-6 transition-all duration-300 ${
                isCompleted
                  ? "bg-gradient-to-br from-primary/10 to-secondary/10 border-primary/50 shadow-[0_0_20px_hsl(var(--neon-cyan)/0.3)]"
                  : "bg-card border-border hover:border-primary/30"
              }`}
            >
              <div className="flex items-start gap-3 mb-4">
                {challenge.type === "daily" ? (
                  <Calendar className="w-8 h-8 text-primary" />
                ) : (
                  <Target className="w-8 h-8 text-secondary" />
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-xl font-bold text-foreground font-cinzel">{challenge.name}</h3>
                    <span
                      className={`text-xs px-2 py-0.5 rounded ${
                        challenge.type === "daily"
                          ? "bg-primary/20 text-primary"
                          : "bg-secondary/20 text-secondary"
                      }`}
                    >
                      {challenge.type.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{challenge.description}</p>
                </div>
              </div>

              {/* Progress */}
              <div className="mb-4">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm text-muted-foreground">Progress</span>
                  <span className="text-sm font-bold text-primary">
                    {challenge.requirement.current} / {challenge.requirement.target}
                  </span>
                </div>
                <Progress value={progressPercent} className="h-2" />
              </div>

              {/* Rewards */}
              <div className="p-3 bg-background/50 border border-border rounded-lg mb-4">
                <p className="text-xs text-muted-foreground mb-2">Rewards</p>
                <div className="flex flex-wrap gap-3 text-sm">
                  {challenge.rewards.xp && <span className="text-primary">+{challenge.rewards.xp} XP</span>}
                  {challenge.rewards.gold && <span className="text-yellow-400">+{challenge.rewards.gold} Gold</span>}
                  {challenge.rewards.gems && <span className="text-neon-purple">+{challenge.rewards.gems} Gems</span>}
                  {challenge.rewards.credits && <span className="text-neon-cyan">+{challenge.rewards.credits} Credits</span>}
                </div>
              </div>

              {/* Action */}
              {isCompleted ? (
                <Button
                  onClick={() => claimReward(challenge.id)}
                  className="w-full bg-gradient-to-r from-primary to-secondary hover:from-primary/80 hover:to-secondary/80"
                >
                  <Trophy className="w-4 h-4 mr-2" />
                  Claim Reward
                </Button>
              ) : (
                <div className="text-center py-2 text-sm text-muted-foreground">
                  {Math.round(progressPercent)}% Complete
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
};
