import db from '../db.js';
import { getSummaryForRange, getActiveActivities } from './occurrences.js';
import { occursOn } from '../lib/recurrence.js';
import { monthRange, eachDate, startOfWeek, daysInMonth } from '../lib/dates.js';

const round = (n) => Math.round(n);

export function scoreColor(score, total) {
  if (!total) return 'grey';
  if (score >= 80) return 'green';
  if (score >= 50) return 'yellow';
  return 'red';
}

function weekKey(date) {
  return startOfWeek(date, 1);
}

export function getMonthStats(userId, year, month) {
  const { start, end } = monthRange(year, month);
  const summary = getSummaryForRange(userId, start, end);

  let totalScheduled = 0;
  let totalCompleted = 0;
  for (const d of summary) {
    totalScheduled += d.total;
    totalCompleted += d.completed;
  }
  const disciplineScore = totalScheduled ? round((totalCompleted / totalScheduled) * 100) : null;

  const daily = summary.map((d) => ({
    ...d,
    score: d.total ? round((d.completed / d.total) * 100) : null,
    color: scoreColor(d.total ? (d.completed / d.total) * 100 : 0, d.total),
  }));

  // Week grouping
  const weeksMap = new Map();
  for (const d of daily) {
    const key = weekKey(d.date);
    if (!weeksMap.has(key)) weeksMap.set(key, []);
    weeksMap.get(key).push(d);
  }
  const weekly = [];
  for (const [weekStart, days] of [...weeksMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    let sched = 0;
    let comp = 0;
    for (const d of days) {
      sched += d.total;
      comp += d.completed;
    }
    const activeDays = days.filter((d) => d.total > 0);
    let bestDay = null;
    let worstDay = null;
    for (const d of activeDays) {
      if (!bestDay || d.score > bestDay.score) bestDay = d;
      if (!worstDay || d.score < worstDay.score) worstDay = d;
    }
    weekly.push({
      weekStart,
      totalScheduled: sched,
      totalCompleted: comp,
      missed: sched - comp,
      avgDiscipline: sched ? round((comp / sched) * 100) : null,
      bestDay: bestDay ? { date: bestDay.date, score: bestDay.score } : null,
      worstDay: worstDay ? { date: worstDay.date, score: worstDay.score } : null,
    });
  }

  // Attendance (only attendance-type activities)
  const attendanceActivities = getActiveActivities(userId).filter(
    (a) => a.activity_type === 'attendance'
  );
  const occRows = db
    .prepare('SELECT * FROM activity_occurrences WHERE user_id = ? AND date >= ? AND date <= ?')
    .all(userId, start, end);
  const occMap = new Map(occRows.map((r) => [`${r.activity_id}|${r.date}`, r]));

  let presentTotal = 0;
  let absentTotal = 0;
  const perActivity = [];
  for (const a of attendanceActivities) {
    let scheduledDays = 0;
    let present = 0;
    let absent = 0;
    for (const date of eachDate(start, end)) {
      if (!occursOn(a, date)) continue;
      const occ = occMap.get(`${a.id}|${date}`);
      if (occ && occ.skipped) continue;
      scheduledDays += 1;
      if (occ && occ.status === 'present') present += 1;
      else if (occ && occ.status === 'absent') absent += 1;
    }
    presentTotal += present;
    absentTotal += absent;
    perActivity.push({
      activityId: a.id,
      title: a.title,
      scheduledDays,
      present,
      absent,
      percentage: present + absent ? round((present / (present + absent)) * 100) : null,
    });
  }
  const attendancePercentage =
    presentTotal + absentTotal ? round((presentTotal / (presentTotal + absentTotal)) * 100) : null;

  return {
    year,
    month,
    daysInMonth: daysInMonth(year, month),
    totalScheduled,
    totalCompleted,
    totalMissed: totalScheduled - totalCompleted,
    completionPercentage: totalScheduled ? round((totalCompleted / totalScheduled) * 100) : null,
    disciplineScore,
    daily,
    weekly,
    attendance: {
      present: presentTotal,
      absent: absentTotal,
      percentage: attendancePercentage,
      perActivity,
    },
  };
}

export function getDayStats(userId, date) {
  const summary = getSummaryForRange(userId, date, date)[0];
  return {
    date,
    total: summary.total,
    completed: summary.completed,
    missed: summary.total - summary.completed,
    score: summary.total ? round((summary.completed / summary.total) * 100) : null,
  };
}
