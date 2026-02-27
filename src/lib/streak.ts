export function computeCurrentStreak(workoutDates: Set<string>, today: string): number {
    let streak = 0;
    const d = new Date(today + "T00:00:00");
    while (true) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      const key = `${yyyy}-${mm}-${dd}`;
      if (!workoutDates.has(key)) break;
      streak += 1;
      d.setDate(d.getDate() - 1);
    }
    return streak;
  }