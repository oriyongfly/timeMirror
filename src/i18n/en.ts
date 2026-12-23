// src/i18n/en.ts
//
// Flat, dot-namespaced keys by area. Raw user text (descriptions, labels,
// template names) never enters this catalog and keeps flowing through
// textContent.

export const en = {
  // ----- App shell / navigation -----
  'app.brand': 'TimeMirror',
  'app.badge': 'Stored on your device',
  'app.nav.morning': 'Morning',
  'app.nav.capture': 'Capture',
  'app.nav.night': 'Night',
  'app.nav.week': 'Week',
  'app.nav.admin': 'Admin',
  'app.privacyNote':
    "Your data never leaves this device. It is stored in your browser's local storage, transferred only when you export a backup, and can be deleted from Settings / Admin.",
  'app.nav.analysis': 'Analysis',
  'app.timerDiscarded': 'A running timer was discarded — the app was closed before it could be stopped.',
  // ----- Banner -----
  'banner.dismiss': 'Dismiss',
  'banner.saveFailed':
    'Your changes could not be saved. Changes may not be saved after you close the app. Try exporting a backup.',
  'banner.migrationFailed':
    'Saved data could not be upgraded and was reset to a backup. Changes may not be saved after you close the app. Try exporting a backup.',

  // ----- Toast -----
  'toast.planItemAdded': 'Plan item added',
  'toast.planItemDeleted': 'Plan item deleted',
  'toast.realityEntryDeleted': 'Reality entry deleted',
  'toast.backupExported': 'Backup exported',
  'toast.backupImported': 'Backup imported',
  'toast.csvLogExported': 'CSV (log) exported',
  'toast.csvPlanExported': 'CSV (plan) exported',
  'toast.templateApplied': 'Applied: {name}',
  'toast.experimentStarted': 'Two-week trial started.',
  'toast.fileReadFailed': 'Could not read the file.',
  'toast.importFailed': 'Import failed.',
  'toast.trimBackupFirst': 'Export a backup before trimming history.',
  'toast.trimRemoved':
    'Trimmed history before {cutoff}: {plan} plan, {reality} log, {summaries} summar(y/ies) removed.',
  'toast.deleteAllDone': 'All data deleted.',

  // ----- Capture view -----
  // ----- Capture view -----
  'capture.form.heading': 'Log activity',
  'capture.form.descPlaceholder': 'What did you just do?',
  'capture.preset.now': 'Now',
  'capture.preset.fiveAgo': '5 min ago',
  'capture.preset.afterLast': 'After last entry',
  'capture.submit': 'Log',
  'capture.submitUpdate': 'Update',
  'capture.feed.empty': 'No entries yet. Start logging your day.',
  'capture.feed.groupTotal': '{mins}m total',
  'capture.feed.cardMeta': '{start} – {end} · {mins}m · {category}',
  'capture.planned.pickerLabel': 'From planned activities?',
  'capture.planned.none': 'Not from plan',
  'capture.planned.noPlan': 'No plan for this day',
  'capture.planned.option': '{time} · {label} · {category}',
  'capture.planned.timesHint':
    'Enter the actual start and end time yourself — we do not auto-fill planned times.',
  'capture.must.label': 'MUST',
  'capture.must.badge': 'MUST',
  'capture.error.startFirst': 'Set a start time first.',
  'capture.error.descEmpty': 'Description cannot be empty.',
  'capture.error.startRequired': 'Start time is required.',
  'capture.error.endRequired': 'End time is required.',
  'capture.error.timeFormat': 'Times must be in HH:MM format.',
  'capture.error.endAfterStart': 'End time must be after start time.',
  'capture.error.outOfDayWindow': 'The time range falls outside the current day window.',
  'capture.error.mustOnlyUnplanned': 'MUST can only be set on unplanned entries.',
  // ----- Week view -----
  'week.heading': 'Week: {from} to {to}',
  'week.total.planned': 'Planned: {mins} mins',
  'week.total.tracked': 'Tracked: {mins} mins',
  'week.total.fidelity': 'Week fidelity: {pct}%',
  'week.best': 'Best day: {day} ({pct}%)',
  'week.best.none': 'Best day: no data yet',
  'week.worst': 'Worst day: {day} ({pct}%)',
  'week.worst.none': 'Worst day: no data yet',
  'week.patterns.heading': 'Activity Patterns',
  'week.patterns.empty':
    'Log entries across 3 or more days to see activity patterns here.',
  'week.patterns.transition': '{from} → {to}',

  // ----- Weekly review -----
  'week.review.heading': 'Weekly Review',
  'week.review.metric': 'Metric: {metric}',
  'week.review.progress': 'Day {elapsed} of {target}',
  'week.review.headline': 'This week: {pct}% fidelity, {mins} mins tracked.',
  'week.review.intentPlaceholderWithPattern': 'Describe the change you want to test',
  'week.review.intentPlaceholderNoPattern': 'Pick a change to test for two weeks',
  'week.review.commit': 'Commit to this change',
  'week.review.templateToggle': "Apply next week's template",
  'week.review.note': 'Reviews apply to the current week.',
  'week.review.metric.planFidelity': 'Plan Fidelity',
  'week.review.metric.distractionCost': 'Distraction Cost',
  'week.review.metric.longestFocusRun': 'Longest Focus Run',
  'week.review.suggestedAction':
    'After {from}, pause before {to}',
  'week.review.confirmReplace':
    'Applying "{name}" will replace the plans for the next seven days. Continue?',
  'week.review.confirmApply': 'Apply "{name}" to the next seven days?',

  // ----- History search -----
  'week.search.heading': 'History search',
  'week.search.placeholder': 'Search descriptions and labels',
  'week.search.anyCategory': 'Any category',
  'week.search.button': 'Search',
  'week.search.empty': 'No matching entries.',
  'week.search.count': 'Showing {shown} of {total} matches.',
  'week.search.row': '{date} · {range} · {description} · {category}',

  // ----- Admin view -----
  'admin.plan.heading': 'Plan',
  'admin.plan.empty': 'No plan items yet.',
  'admin.plan.row': '{time} · {label} · {mins}m',
  'admin.plan.addButton': 'Add Plan Item',
  'admin.plan.placeholderLabel': 'Label',
  'admin.plan.placeholderDuration': 'Minutes',
  'admin.templates.heading': 'Templates',
  'admin.templates.apply': 'Apply: {name}',
  'admin.templates.confirmReplace':
    'This will replace your current plan with "{name}". Continue?',
  'admin.reality.heading': 'Reality',
  'admin.reality.empty': 'No reality entries yet.',
  'admin.reality.row': '{start} – {end} · {description} · {category}',
  'admin.gateHint':
    'Viewing a past day (read-only). Use the date bar to unlock editing.',
  'admin.plan.gateTitle': 'Plan Your Full Day',
  'admin.plan.gateProgress': '{covered} of 1440 minutes planned',
  'admin.plan.gateHint': 'All 1440 minutes must be planned before you can go to Morning.',
  'admin.plan.complete': 'Full day planned — ready for Morning.',
  'admin.plan.goMorning': 'Go to Morning',
  'admin.plan.missingGaps': 'Missing: {gaps}',
  'admin.plan.outOfDayRange': "Block must fall within today's 24-hour window.",
  'admin.plan.overlap': 'This block overlaps an existing plan block.',
  'admin.plan.schedulePreviewTitle': 'Day Schedule',
  'admin.data.heading': 'Data',
  'admin.data.export': 'Export',
  'admin.data.exportCsvLog': 'Export CSV (log)',
  'admin.data.exportCsvPlan': 'Export CSV (plan)',
  'admin.data.import': 'Import',
  'admin.storage.heading': 'Storage',
  'admin.storage.planBlocks': 'Plan blocks: {count}',
  'admin.storage.realityEntries': 'Reality entries: {count}',
  'admin.storage.completions': 'Completions: {count}',
  'admin.storage.summaries': 'Summaries: {count}',
  'admin.storage.templates': 'Templates: {count}',
  'admin.storage.experiments': 'Experiments: {count}',
  'admin.storage.approxSize': 'Approx. size: {kb} KB',
  'admin.retention.30': 'Keep 30 days',
  'admin.retention.90': 'Keep 90 days',
  'admin.retention.180': 'Keep 180 days',
  'admin.retention.365': 'Keep 1 year',
  'admin.retention.all': 'Keep everything',
  'admin.trim.button': 'Trim older data',
  'admin.trim.confirm':
    'Trim data before {cutoff}?\nThis removes {plan} plan block(s), {reality} reality entr(y/ies), and {summaries} summar(y/ies). Continue?',
  'admin.danger.note':
    'Removes every plan, log entry, summary, experiment, and backup stored on this device. This cannot be undone.',
  'admin.danger.button': 'Delete all my data',
  'admin.danger.armed': 'Click again to confirm — permanent',
  'admin.import.confirm':
    'Import will replace all current data with {plan} plan block(s) and {reality} reality entr(y/ies).\n\nContinue?',
  'admin.import.confirmWithRange':
    'Import will replace all current data with {plan} plan block(s) and {reality} reality entr(y/ies).\nDate range: {range}\n\nContinue?',

  // ----- Help -----
  'help.heading': 'Help',
  'help.admin.heading': 'Plan your day in Admin',
  'help.admin.body':
    'Plan your full 24h in Admin before the day begins.',
  'help.morning.heading': 'Morning',
  'help.morning.body':
    'Morning shows your plan read-only; it unlocks when the plan covers 1440 mins.',
  'help.capture.heading': 'Capture',
  'help.capture.body':
    'Capture logs what you actually did: pick start/end, choose planned or unplanned, mark MUST for obligations.',
  'help.night.heading': 'Night',
  'help.night.body':
    'Night unlocks only when all 24 hours are captured; it shows adherence and asks for unplanned reasons.',
  'help.privacy.heading': 'Privacy',
  'help.privacy.body':
    'Stored on your device. Your data never leaves this device; export is the only transfer mechanism, and deletion is available here in Admin.',
  'help.data.heading': 'Export, import, CSV, trim, and delete-all',
  'help.data.body':
    'Export writes a JSON backup; import replaces all current data with a chosen backup. CSV exports read the full log or plan for spreadsheets. Trim removes history older than a cutoff. Delete all my data erases everything stored on this device and cannot be undone.',
  'help.analysis.heading': 'Analysis',
  'help.analysis.body':
    'Analysis shows trends across your chosen date range.',
  // ----- Common -----
  'common.delete': 'Delete',
  'common.edit': 'Edit',
  'common.undo': 'Undo',
  'common.cancel': 'Cancel',
  'common.planned': 'Planned',
  'common.unplanned': 'Unplanned',


  // ----- Morning -----
  'morning.empty': 'No plan for today. Add items in Admin.',
  'morning.gate.title': 'Plan Your Full Day',
  'morning.gate.progress': '{covered} of 1440 minutes planned',
  'morning.gate.fill': 'Complete Your Plan',
  'morning.gate.missing': 'Missing: {gaps}',
  'morning.heading': "Today's Plan",
  'morning.subline': 'Your plan for {date}',
  'morning.complete': 'Plan is complete — go capture what actually happens.',
  'morning.goCapture': 'Start Capturing',

  // ----- Night -----
  'night.empty': 'Log some entries during the day to see your review.',
  'night.review.heading': 'Daily Review',
  'night.review.noRules': 'No entries logged today.',
  'night.waterfall.heading': 'Deviation Waterfall',
  'night.gantt.heading': 'Overlay Gantt',
  'night.categories.heading': 'Category Breakdown',
  'night.share.button': 'Share Day Summary',
  'night.share.preparing': 'Preparing share card...',
  'night.share.ready': 'Ready to share!',
  'night.share.failed': 'Could not generate share card.',
  'night.experiment.heading': 'Experiment',
  'night.experiment.defaultSuggestion': 'Pick one change to test for two weeks.',
  'night.experiment.titlePlaceholder': 'Name your experiment',
  'night.experiment.start': 'Start 2-week trial',
  'night.experiment.finish': 'Finish and compare',
  'night.experiment.historyHeading': 'Past experiments',
  'night.experiment.historyNumbers': '{before} → {after} ({days} days compared)',
  'night.experiment.noResult': 'No result recorded.',
  'night.experiment.honesty': '2 weeks is a small sample.',
  'night.experiment.insufficient': 'Insufficient data for a comparison.',
    // ----- Night gate & performance -----
  'night.gate.title': 'Capture Your Full Day',
  'night.gate.progress': '{covered} of 24 hours captured',
  'night.gate.fill': 'Fill Captured Activities',

  'night.performance.heading': 'Performance',
  'night.performance.score': 'Score: {score}/100',
  'night.performance.component.planAdherence': 'Plan Adherence',
  'night.performance.component.captureCompleteness': 'Capture Completeness',
  'night.performance.component.unplannedControl': 'Unplanned Control',
  'night.performance.component.consistency': 'Consistency',

  'night.stats.plannedHrs': 'Planned hrs',
  'night.stats.capturedHrs': 'Captured hrs',
  'night.stats.unplannedHrs': 'Unplanned hrs',
  'night.stats.executionPct': 'Execution %',

  'night.timeline.heading': '24-Hour Timeline',
  'night.execDonut.heading': 'Plan Execution',

  'night.why.heading': 'Why Did Unplanned Activities Happen?',
  'night.why.toggle': 'Edit reasons',
  'night.why.save': 'Save',
  'night.why.allDone': 'All unplanned activities have a reason.',
  'night.why.saved': 'Reason saved',

  'night.reasons.heading': 'Unplanned Reasons',
  'night.leaks.heading': 'Top Leaks',
  'night.leaks.item': '{reason}: {pct}%',

  'night.trend.heading': '7-Day Performance Trend',
  'night.streak.label': '{n} days fully captured',

  // ----- Unplanned reason labels -----
  'night.reason.PEER_PRESSURE': 'Peer pressure',
  'night.reason.CARELESSNESS': 'Carelessness',
  'night.reason.FORGOT_TO_CHECK_PAGE': 'Forgot to check page',
  'night.reason.FATIGUE': 'Fatigue',
  'night.reason.EMERGENCY': 'Emergency',
  'night.reason.PROCRASTINATION': 'Procrastination',
  'night.reason.DISTRACTION': 'Distraction',
  'night.reason.OTHER': 'Other',
  'night.reason.NONE': 'No reason given',

  // ----- Charts -----
  'chart.common.empty': 'No entries logged yet',
  'chart.common.noData': 'no data',
  'chart.common.date': 'Date',
  'chart.common.totalMins': 'Total mins',
  'chart.common.mins': '{mins} mins',
  'chart.executionBars.ariaLabel': 'Daily plan fidelity, last seven days',
  'chart.executionBars.fidelity': 'Fidelity',
  'chart.executionBars.desc': 'Execution bars: {days}.',
  'chart.executionBars.cellTitle': '{date} ({weekday}): {pct}% fidelity',
  'chart.executionBars.cellTitleNoData': '{date} ({weekday}): no data',
  'chart.gantt.ariaLabel': 'Daily activity timeline',
  'chart.gantt.desc': 'Daily timeline: {count} activity blocks from {start} to {end}{gaps}',
  'chart.gantt.descGaps': ', with {gaps} unaccounted gaps.',
  'chart.gantt.descNoGaps': '.',
  'chart.gantt.gapTitle': '? — {label} ({mins} mins)',
  'chart.gantt.barTitle': '{label} — {mins} mins ({status})',
  'chart.gantt.colActivity': 'Activity',
  'chart.gantt.colStart': 'Start',
  'chart.gantt.colDuration': 'Duration',
  'chart.gantt.colType': 'Type',
  'chart.categories.ariaLabel': 'Category time breakdown',
  'chart.categories.desc': 'Category breakdown: top categories by time — {top3}.',
  'chart.categories.cellTitle': '{category}: {mins} mins planned',
  'chart.categories.cellTitleUnplanned': '{category}: {mins} mins unplanned',
  'chart.categories.colCategory': 'Category',
  'chart.categories.colPlannedMins': 'Planned mins',
  'chart.categories.colUnplannedMins': 'Unplanned mins',
  'chart.categories.more': 'and {count} more categories',

  // ----- Share card -----
  'chart.shareCard.noData': 'No data logged today',
  'chart.shareCard.metricPlanFidelity': 'Plan fidelity',
  'chart.shareCard.metricLongestFocusRun': 'Longest focus run',
  'chart.shareCard.metricInterruptions': 'Interruptions',
  'chart.shareCard.footer': 'TimeMirror · Stored on your device',
  'chart.shareCard.shareTitle': 'My Day — TimeMirror',

  // ----- Trend line -----
  'chart.trendLine.empty': 'Log entries across at least 2 days to see your trend',
  'chart.trendLine.ariaLabel': 'Plan fidelity trend over recent days',
  'chart.trendLine.cellTitle': '{date}: {pct}% fidelity',

  // ----- Weekly heatmap -----
  'chart.weeklyHeatmap.empty':
    'Log entries across multiple days to see your weekly heatmap',
  'chart.weeklyHeatmap.ariaLabel': 'Weekly activity heatmap',
  'chart.weeklyHeatmap.cellTitle': '{date}: {pct}% fidelity',
  'chart.weeklyHeatmap.legendLow': 'low',
  'chart.weeklyHeatmap.legendHigh': 'high',

  // ----- Date bar -----
  'dateBar.pastDayNotice': 'Viewing a past day (read-only)',
  'dateBar.editingUnlocked': 'Editing unlocked',
  'dateBar.editAnyway': 'Edit anyway',

  // ----- Admin validation messages -----
  'admin.plan.labelEmpty': 'Label cannot be empty.',
  'admin.plan.durationInvalid': 'Duration must be a positive number.',
  'admin.plan.timeRequired': 'Time is required.',
  'admin.plan.timeFormat': 'Time must be in HH:MM format.',

  // ----- Experiment fallback -----
  'week.untitledExperiment': 'Untitled experiment',

  'chart.monthCalendar.ariaLabel': '{month} calendar',
  'chart.monthCalendar.cellTitle': '{date}: {pct}% fidelity',
  'chart.monthCalendar.cellTitleNoData': '{date}: no data',
  'chart.monthCalendar.cellDesc': 'Day {date} with plan fidelity {pct} percent',
  'chart.monthCalendar.cellDescNoData': 'Day {date} with no recorded data',
  'chart.monthCalendar.legend': 'Fidelity',
  'chart.monthCalendar.colState': 'State',
  'chart.monthCalendar.stateData': 'data',
  'chart.monthCalendar.stateNoData': 'no-data',


  // ----- Analysis view -----
  'analysis.range.7d': 'Last 7 days',
  'analysis.range.30d': 'Last 30 days',
  'analysis.range.90d': 'Last 90 days',
  'analysis.range.all': 'All time',
  'analysis.range.from': 'From',
  'analysis.range.to': 'To',
  'analysis.range.badge': '{days} days · {entries} entries',
  'analysis.headline.adherence': 'Overall plan adherence',
  'analysis.headline.delta': '{pts} pts vs previous {days}d',
  'analysis.hourly.heatmap.title': 'Adherence by hour and weekday',
  'analysis.hourly.line.title': 'Adherence by hour',
  'analysis.hourly.tooltip': 'Hour {hour}, {weekday}: {pct}%',
  'analysis.reasons.area.title': 'Unplanned reasons over the day',
  'analysis.reasons.heatmap.title': 'Reasons by hour',
  'analysis.reasons.metric.minutes': 'Minutes',
  'analysis.reasons.metric.count': 'Count',
  'analysis.reasons.unknown': 'No reason given',
  'analysis.drift.title': 'Reason share drift',
  'analysis.drift.other': 'Other',
  'analysis.leaks.hours.title': 'Top leak hours',
  'analysis.leaks.reasons.title': 'Top leak reasons',
  'analysis.must.title': 'MUST ratio',
  'analysis.scatter.title': 'Deviation scatter',
  'analysis.deviation.title': 'Deviation',
  'analysis.empty.range': 'No data in this range',


} as const;