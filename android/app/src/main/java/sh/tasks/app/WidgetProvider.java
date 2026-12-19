package sh.tasks.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * v78: the home-screen widget.
 *
 * updatePeriodMillis has a 30-minute floor, which is useless for a countdown,
 * so the provider arms its own one-minute repeating alarm while at least one
 * widget exists and cancels it when the last one is removed. Nothing here
 * computes state: the app pushes a model (see WidgetStore) and this class draws
 * it. The countdown is derived from absolute startMs/endMs so it stays right
 * even if the app has not run today.
 */
public class WidgetProvider extends AppWidgetProvider {

    static final String ACTION_TICK = "sh.tasks.app.WIDGET_TICK";
    /** v81: the quest row's fill-in intent carries these, and CompleteReceiver
     *  reads them back. Names live here so the two halves cannot drift. */
    static final String EXTRA_QUEST_ID = "questId";
    static final String EXTRA_QUEST_NAME = "questName";
    private static final long TICK_MS = 60000L;
    /** Older than this and the model is yesterday's news, not a schedule. */
    private static final long MAX_AGE_MS = 36L * 60L * 60L * 1000L;

    @Override
    public void onUpdate(Context context, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(context));
    }

    @Override
    public void onEnabled(Context context) {
        super.onEnabled(context);
        arm(context);
    }

    @Override
    public void onDisabled(Context context) {
        super.onDisabled(context);
        // The last widget is gone: stop waking the device every minute.
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(tickIntent(context));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_TICK.equals(intent.getAction())) refreshAll(context);
    }

    /** Redraws every placed widget. Cheap: one JSON read, one RemoteViews. */
    static void refreshAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) return;
        ComponentName me = new ComponentName(context, WidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(me);
        if (ids == null || ids.length == 0) return;
        for (int id : ids) mgr.updateAppWidget(id, build(context));
    }

    private static PendingIntent tickIntent(Context context) {
        Intent i = new Intent(context, WidgetProvider.class);
        i.setAction(ACTION_TICK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(context, 0, i, flags);
    }

    private static void arm(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        // First fire on the next whole minute, so the countdown changes on the
        // minute rather than drifting with whatever second the widget was made.
        Calendar next = Calendar.getInstance();
        next.add(Calendar.MINUTE, 1);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        am.setRepeating(AlarmManager.RTC, next.getTimeInMillis(), TICK_MS, tickIntent(context));
    }

    // ---- drawing -------------------------------------------------------

    /** v85: what the model means RIGHT NOW.
     *
     *  The push carries absolute times and one "next" routine, frozen at the
     *  moment the app pushed. The alarm redrew every minute but re-read that
     *  same snapshot, so the countdown only moved when the app was opened --
     *  the "always about five hours behind" he saw. This recomputes the state
     *  against the real clock on every redraw: a window that has passed stops
     *  being "now", the next unchecked routine becomes it, and the day ends
     *  when nothing is left.
     */
    static JSONObject liveState(JSONObject m, long nowMs) {
        if (m == null) return null;
        JSONObject sched = m.optJSONObject("schedule");
        if (sched == null) return m;              // an older push, nothing to redo
        JSONArray items = sched.optJSONArray("items");
        JSONObject out = new JSONObject();
        if (items == null || items.length() == 0) {
            try {
                out.put("state", "empty");
                out.put("next", JSONObject.NULL);
                out.put("total", m.optInt("total", 0));
                out.put("done", m.optInt("done", 0));
                out.put("day", m.optString("day", ""));
                out.put("quests", m.optJSONArray("quests") == null ? new JSONArray() : m.optJSONArray("quests"));
            } catch (Exception e) { return m; }
            return out;
        }
        JSONObject current = null, upcoming = null;
        int done = 0;
        for (int i = 0; i < items.length(); i++) {
            JSONObject it = items.optJSONObject(i);
            if (it == null) continue;
            boolean isDone = it.optBoolean("done", false);
            if (isDone) done++;
            long start = it.optLong("startMs", 0L);
            long end = it.optLong("endMs", 0L);
            if (current == null && start <= nowMs && nowMs < end) current = it;
            // the next thing still TO DO: a routine already ticked is not next
            if (upcoming == null && start > nowMs && !isDone) upcoming = it;
        }
        JSONObject pick = current != null ? current : upcoming;
        try {
            out.put("total", m.optInt("total", items.length()));
            out.put("done", done);
            out.put("state", pick == null ? "done" : (pick == current ? "now" : "next"));
            out.put("next", pick == null ? JSONObject.NULL : pick);
            out.put("day", m.optString("day", ""));
            out.put("quests", m.optJSONArray("quests") == null ? new JSONArray() : m.optJSONArray("quests"));
        } catch (Exception e) { return m; }
        return out;
    }

    static RemoteViews build(Context context) {
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_routine);
        String raw = WidgetStore.readModel(context);
        JSONObject m = null;
        try { if (raw != null) m = new JSONObject(raw); } catch (Exception e) { m = null; }

        v.setOnClickPendingIntent(R.id.widget_root, openApp(context));
        JSONObject settings = m == null ? null : m.optJSONObject("widget");
        String design = settings == null ? "terminal" : settings.optString("design", "terminal");
        String view = settings == null ? "routines" : settings.optString("view", "routines");
        int bg = widgetBackground(design);
        int accent = android.graphics.Color.parseColor("amber".equals(design) ? "#FFFFBF66" : "violet".equals(design) ? "#FFD0A4FF" : "phosphor".equals(design) ? "#FFEDEDED" : "#FF71F5CF");
        v.setInt(R.id.widget_root, "setBackgroundResource", bg);
        v.setTextColor(R.id.widget_state, accent);
        v.setTextColor(R.id.widget_count, accent);
        v.setTextColor(R.id.widget_date, accent);
        if ("clock".equals(view)) {
            renderAlternative(v, view, settings, System.currentTimeMillis());
            return v;
        }

        if (m == null || !fresh(m)) {
            // one honest line, and the panel opens the app. A tick that cannot
            // complete anything is not drawn at all.
            v.setTextViewText(R.id.widget_state, "open tasks.sh to sync");
            v.setTextViewText(R.id.widget_label, "");
            v.setTextViewText(R.id.widget_meta, "");
            v.setTextViewText(R.id.widget_after, "");
            v.setTextViewText(R.id.widget_count, "");
            v.setProgressBar(R.id.widget_progress, 100, 0, false);
            v.setViewVisibility(R.id.widget_tick, View.GONE);
            v.setViewVisibility(R.id.widget_quest_row, View.GONE);
            v.setTextViewText(R.id.widget_date, "");
            v.setInt(R.id.widget_root, "setBackgroundResource", bg);
            return v;
        }

        long now = System.currentTimeMillis();
        if (!"routines".equals(view) && settings != null && settings.optJSONObject("summary") != null) {
            renderAlternative(v, view, settings, now);
            return v;
        }
        JSONObject live = liveState(m, now);
        if (live != null) m = live;

        int total = m.optInt("total", 0);
        int doneN = m.optInt("done", 0);
        JSONObject next = m.optJSONObject("next");
        String state = m.optString("state", "");

        // ---- line 1: what is happening, and for how much longer -----------
        // v88: this line carries ONLY state and time. No routine name, no
        // countdown of the day -- he asked for the current routine, its
        // progress, how long it lasts, and what is next.
        String line;
        if ("empty".equals(state) || total == 0) {
            line = "no routines yet";
        } else if (next == null) {
            line = "all routines done";
        } else if ("now".equals(state)) {
            long left = Math.max(0L, next.optLong("endMs", now) - now);
            line = "now  ·  " + span(left) + " left";
        } else {
            long toGo = next.optLong("startMs", now) - now;
            line = toGo <= 0 ? "starting now" : "next in " + span(toGo);
        }
        v.setTextViewText(R.id.widget_state, line);

        // ---- line 2: the current routine --------------------------------
        boolean doneToday = next != null && next.optBoolean("doneToday", false);
        String label = next == null ? "" : next.optString("label", "");
        if ("empty".equals(state)) label = "";
        v.setTextViewText(R.id.widget_label, label);

        // ---- line 3: its clock and its length ---------------------------
        String meta = "";
        if (next != null) {
            String clock = next.optString("time12", "");
            if (clock.isEmpty()) clock = to12h(next.optString("time", ""));
            int dur = next.optInt("duration", 0);
            meta = clock;
            if (dur > 0) meta = meta.isEmpty() ? dur + " min" : meta + "  ·  " + dur + " min";
        }
        v.setTextViewText(R.id.widget_meta, meta);

        // ---- line 4: what comes after it --------------------------------
        String afterLabel = next == null ? "" : next.optString("afterLabel", "");
        String afterClock = next == null ? "" : next.optString("afterTime12", "");
        String after = "";
        if (!afterLabel.isEmpty()) {
            after = "then " + afterLabel + (afterClock.isEmpty() ? "" : "  ·  " + afterClock);
        }
        v.setTextViewText(R.id.widget_after, after);

        // ---- how far through the current routine we are -----------------
        int pct = 0;
        if (next != null && "now".equals(state)) {
            long start = next.optLong("startMs", now);
            long end = next.optLong("endMs", now);
            if (end > start) {
                pct = (int) Math.max(0L, Math.min(100L, Math.round((now - start) * 100.0 / (end - start))));
            }
        } else if (next == null && total > 0) {
            pct = 100;
        }
        v.setProgressBar(R.id.widget_progress, 100, pct, false);

        // ---- the corner: how many of the day are done -------------------
        v.setTextViewText(R.id.widget_count, total > 0 ? doneN + "/" + total : "");

        // ---- the tick: present only when it can do something ------------
        if (next == null) {
            v.setViewVisibility(R.id.widget_tick, View.GONE);
        } else {
            v.setViewVisibility(R.id.widget_tick, View.VISIBLE);
            Intent ci = new Intent(context, CompleteReceiver.class);
            ci.setAction(CompleteReceiver.ACTION_COMPLETE);
            ci.putExtra("id", next.optString("id", ""));
            ci.putExtra("day", m.optString("day", ""));
            ci.putExtra("already", doneToday);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            v.setOnClickPendingIntent(R.id.widget_tick, PendingIntent.getBroadcast(
                    context, next.optString("id", "w").hashCode(), ci, flags));
        }

        // ---- v95.1: header date, state colour, quest row -----------------
        v.setTextViewText(R.id.widget_date, headerDate(now));
        v.setInt(R.id.widget_root, "setBackgroundResource", bg);

        JSONArray quests = m.optJSONArray("quests");
        int qTotal = quests == null ? 0 : quests.length();
        int qDone = 0;
        JSONObject nextQuest = null;
        for (int i = 0; i < qTotal; i++) {
            JSONObject q = quests.optJSONObject(i);
            if (q == null) continue;
            if (q.optBoolean("done", false)) qDone++;
            else if (nextQuest == null) nextQuest = q;
        }
        if (qTotal == 0) {
            v.setViewVisibility(R.id.widget_quest_row, View.GONE);
        } else {
            v.setViewVisibility(R.id.widget_quest_row, View.VISIBLE);
            if (nextQuest == null) {
                v.setTextViewText(R.id.widget_quest, "quests  " + qDone + "/" + qTotal + "  \u00b7  all done");
                v.setViewVisibility(R.id.widget_quest_tick, View.GONE);
            } else {
                v.setTextViewText(R.id.widget_quest, qDone + "/" + qTotal + "  \u00b7  " + nextQuest.optString("label", "quest"));
                v.setViewVisibility(R.id.widget_quest_tick, View.VISIBLE);
                Intent qi = new Intent(context, CompleteReceiver.class);
                qi.setAction(CompleteReceiver.ACTION_COMPLETE);
                qi.putExtra("kind", "quest");
                qi.putExtra(EXTRA_QUEST_ID, nextQuest.optString("id", ""));
                qi.putExtra(EXTRA_QUEST_NAME, nextQuest.optString("label", ""));
                qi.putExtra("day", m.optString("day", ""));
                int qflags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
                v.setOnClickPendingIntent(R.id.widget_quest_tick, PendingIntent.getBroadcast(
                        context, ("q" + nextQuest.optString("id", "q")).hashCode(), qi, qflags));
            }
        }
        return v;
    }

    private static int widgetBackground(String design) {
        if ("phosphor".equals(design)) return R.drawable.widget_bg_mono;
        if ("amber".equals(design)) return R.drawable.widget_bg_amber;
        if ("violet".equals(design)) return R.drawable.widget_bg_violet;
        return R.drawable.widget_bg;
    }

    /** Other views use only the app's actual snapshot; the clock ticks natively. */
    private static void renderAlternative(RemoteViews v, String view, JSONObject settings, long now) {
        v.setTextViewText(R.id.widget_date, headerDate(now));
        v.setTextViewText(R.id.widget_count, "tasks.sh");
        v.setViewVisibility(R.id.widget_tick, View.GONE);
        v.setViewVisibility(R.id.widget_quest_row, View.GONE);
        v.setViewVisibility(R.id.widget_progress, View.GONE);
        v.setTextViewText(R.id.widget_after, "");
        JSONObject summary = settings == null ? null : settings.optJSONObject("summary");
        if ("clock".equals(view)) {
            java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("h:mm a", java.util.Locale.US);
            f.setTimeZone(java.util.TimeZone.getTimeZone("Asia/Kolkata"));
            v.setTextViewText(R.id.widget_state, "> clock / IST");
            v.setTextViewText(R.id.widget_label, f.format(new java.util.Date(now)));
            v.setTextViewText(R.id.widget_meta, "tap to open tasks.sh");
        } else if ("streak".equals(view) && summary != null) {
            v.setTextViewText(R.id.widget_state, "> best current streak");
            int days = summary.optInt("bestStreak", 0);
            v.setTextViewText(R.id.widget_label, days + (days == 1 ? " day" : " days"));
            v.setTextViewText(R.id.widget_meta, "best individual routine, quest or daily");
        } else if ("calendar".equals(view) && summary != null) {
            v.setTextViewText(R.id.widget_state, "> activity / last 7 days");
            JSONArray days = summary.optJSONArray("days");
            StringBuilder marks = new StringBuilder();
            StringBuilder dates = new StringBuilder();
            if (days != null) for (int i = 0; i < days.length(); i++) {
                JSONObject d = days.optJSONObject(i); if (d == null) continue;
                if (marks.length() > 0) { marks.append("  "); dates.append(" "); }
                marks.append(d.optBoolean("done", false) ? "■" : "□");
                String date = d.optString("date", ""); dates.append(date.length() >= 10 ? date.substring(8) : "--");
            }
            v.setTextViewText(R.id.widget_label, marks.toString());
            v.setTextViewText(R.id.widget_meta, dates.toString());
            v.setTextViewText(R.id.widget_after, "■ completed  □ no activity");
        } else if (summary != null) {
            v.setTextViewText(R.id.widget_state, "> stats / snapshot");
            v.setTextViewText(R.id.widget_label, "LV " + summary.optInt("level", 1));
            v.setTextViewText(R.id.widget_meta, summary.optInt("totalXP", 0) + " total XP");
            v.setTextViewText(R.id.widget_after, "best streak " + summary.optInt("bestStreak", 0) + " days");
        }
    }

    /** "WED 17 DEC" in IST. */
    static String headerDate(long nowMs) {
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("EEE d MMM", java.util.Locale.US);
        f.setTimeZone(java.util.TimeZone.getTimeZone("Asia/Kolkata"));
        return f.format(new java.util.Date(nowMs)).toUpperCase(java.util.Locale.US);
    }

    /** "1h 20m", "45m" -- never a raw millisecond count. */
    static String span(long ms) {
        long mins = Math.max(0L, (ms + 59999L) / 60000L);
        if (mins < 60) return mins + "m";
        return (mins / 60) + "h " + (mins % 60) + "m";
    }

    /** The panel tap: open tasks.sh, the same way the launcher would. */
    private static PendingIntent openApp(Context context) {
        Intent i = new Intent(context, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, 42, i, flags);
    }

    /** "YYYY-MM-DD" in IST, the same calendar day the app uses. */
    static String istDay(long nowMs) {
        java.util.TimeZone tz = java.util.TimeZone.getTimeZone("Asia/Kolkata");
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US);
        f.setTimeZone(tz);
        return f.format(new java.util.Date(nowMs));
    }

    private static boolean fresh(JSONObject m) {
        if (m.optInt("v", 0) != 1) return false;
        long updated = m.optLong("updatedAt", 0L);
        if (updated <= 0) return false;
        // v85: a schedule for today stays usable all day. MAX_AGE_MS used to be the
        // only test, so a model pushed yesterday evening was discarded at noon
        // and the widget fell back to "open tasks.sh to sync".
        String day = m.optString("day", "");
        String today = istDay(System.currentTimeMillis());
        if (!day.isEmpty() && day.equals(today)) return true;
        return Math.abs(System.currentTimeMillis() - updated) < MAX_AGE_MS;
    }

    /** "18:40" -> "6:40 PM". Never 24-hour: the widget is a clock, and a
     *  clock he has to convert in his head is decoration. */
    static String to12h(String hhmm) {
        if (hhmm == null) return "";
        String[] parts = hhmm.split(":");
        if (parts.length < 2) return hhmm;
        int h, m;
        try {
            h = Integer.parseInt(parts[0].trim());
            m = Integer.parseInt(parts[1].trim());
        } catch (Exception e) {
            return hhmm;
        }
        int hh = ((h % 24) + 24) % 24;
        String suffix = hh < 12 ? "AM" : "PM";
        int h12 = hh % 12 == 0 ? 12 : hh % 12;
        return String.format(java.util.Locale.US, "%d:%02d %s", h12, m, suffix);
    }

    /**
     * The line above the routine. Kept word for word in step with
     * widgetHeadline() in app.jsx, which is the copy the tests pin down.
     *
     * The order is load-bearing and used to be wrong: "already ticked" was
     * tested before the state, so a routine in progress printed "done today"
     * and the countdown -- the reason the widget exists -- never appeared.
     */
    static String headline(JSONObject m, long nowMs) {
        if (m == null || "empty".equals(m.optString("state")) || m.optInt("total", 0) == 0) {
            return "no routines";
        }
        JSONObject next = m.optJSONObject("next");
        if (next == null) {
            return m.optInt("done", 0) >= m.optInt("total", 0) ? "all done" : "day over";
        }
        boolean done = next.optBoolean("doneToday", false);

        if ("now".equals(m.optString("state"))) {
            long left = Math.max(0L, next.optLong("endMs", nowMs) - nowMs);
            long mins = (left + 59999L) / 60000L;
            String tail = mins >= 60 ? (mins / 60) + "h " + (mins % 60) + "m left" : mins + "m left";
            return done ? "done · " + tail + " to go" : "now · " + tail;
        }
        long toStart = next.optLong("startMs", nowMs) - nowMs;
        if (toStart <= 0) return "starting now";
        long mins = Math.max(0L, Math.round(toStart / 60000.0));
        String tail = mins < 60 ? mins + "m" : (mins / 60) + "h " + (mins % 60) + "m";
        return done ? "done today · next in " + tail : "next in " + tail;
    }
}
