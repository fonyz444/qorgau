/**
 * English UI strings.
 *
 * Every piece of interface text lives here so that Russian (ru.js) and
 * Kazakh (kk.js) translations can be added later with the same keys.
 * Placeholders use the {name} syntax and are filled in by t() in ./index.js.
 */
const en = {
  app: {
    name: 'Qorgau',
    wordmark: 'QORGAU',
    cityTag: 'ALMATY · KZ',
    tagline: 'Train to Spot the Scam',
    skipToContent: 'Skip to main content',
    footerTag: 'QORGAU · EDUCATIONAL PROTOTYPE',
    footer: 'All banks, phone numbers and links shown in these simulations are fictional examples.',
  },

  nav: {
    label: 'Main navigation',
    home: 'Home',
    simulations: 'Simulations',
    progress: 'Progress',
  },

  home: {
    eyebrow: 'DECODE THE THREAT · PROTECT THE HUMAN',
    title: 'QORGAU',
    intro:
      'Qorgau helps residents of Almaty learn to recognize phishing messages, fake websites and scam calls through safe, interactive simulations with instant feedback.',
    start: 'Start learning',
    simulationsEyebrow: 'TRAINING MODULES',
    simulationsHeading: 'Three simulations',
    simulationsIntro: 'Each simulation has 3 realistic scenarios and takes about 5 minutes.',
    openSimulation: 'Open simulation',
    caseLabel: 'CASE / 0{number}',
  },

  simulations: {
    phishing: {
      title: 'Phishing message',
      description: 'Decide what to do with suspicious SMS and emails that pretend to be from your bank, Kazpost or eGov.',
    },
    'fake-website': {
      title: 'Fake website',
      description: 'Find the warning signs on copies of banking and government-services websites.',
    },
    'scam-call': {
      title: 'Scam call',
      description: 'Talk to a fake “bank security service” and choose replies that keep your money safe.',
    },
    deepfakes: {
      title: 'Deepfakes',
      description: 'Learn to recognize fake videos and cloned voices of people you know.',
    },
  },

  simulationsPage: {
    eyebrow: 'CASE FILES · 04 MODULES',
    title: 'Simulations',
    intro: 'Choose a simulation. You can replay any of them; your latest score is saved.',
    comingSoon: 'Coming soon',
    completed: 'Completed',
    notCompleted: 'Not completed',
    scoreLabel: '{score} / {max}',
    start: 'Start',
    replay: 'Replay',
  },

  simulationPage: {
    backToList: 'Back to simulations',
  },

  shell: {
    allSimulations: 'All simulations',
    simulatedScenario: 'Simulated scenario',
    progressLabel: 'Scenario progress',
    scenarioOf: 'Scenario {current} of {total}',
    score: 'Score: {score} / {max}',
    stepCorrect: 'Scenario {number}: correct',
    stepIncorrect: 'Scenario {number}: incorrect',
    stepCurrent: 'Scenario {number}: current',
    stepUpcoming: 'Scenario {number}: not started',
    correct: 'Correct',
    incorrect: 'Incorrect',
    pointsEarned: '+{points} points',
    noPoints: '0 points',
    next: 'Next scenario',
    seeResults: 'See results',
  },

  phishing: {
    smsChannel: 'SMS message',
    emailChannel: 'Email',
    inbox: 'Inbox',
    from: 'From',
    subject: 'Subject',
    linkPreviewLabel: 'Link preview',
    prompt: 'What would you do?',
    bestChoice: 'Best choice',
    yourChoice: 'Your choice',
    mistake: 'You chose “{chosen}”. {explanation}',
  },

  fakeWebsite: {
    instructions: 'Select every suspicious part of this website — including the address bar — then click Submit.',
    flaggedCount: 'Flagged: {count}',
    httpsSecure: 'HTTPS',
    httpsNotSecure: 'Not secure',
    flaggedBadge: 'Flagged',
    foundBadge: 'Found',
    missedBadge: 'Missed',
    falsePositiveBadge: 'False positive',
    submit: 'Submit',
    summaryPerfect: 'You spotted all {total} warning signs with no false positives.',
    summaryPartial: 'Found {found} of {total} warning signs · Missed: {missed} · False positives: {falsePositives}.',
    resultsHeading: 'Inspection breakdown',
    foundHeading: 'Signs found ({count})',
    missedHeading: 'Signs missed ({count})',
    falsePositivesHeading: 'False positives ({count})',
    noneInGroup: 'None.',
    mistakeMissed: 'Missed “{label}”: {explanation}',
    mistakeFalsePositive: 'Flagged safe element “{label}”: {explanation}',
  },

  scamCall: {
    incomingCall: 'Incoming call',
    callEnded: 'Call ended',
    unknownCaller: 'Unknown number (+7 7XX XXX XX XX)',
    statusActive: 'Active call',
    statusSafe: 'Safe',
    statusScammed: 'Scammed',
    callerLabel: 'Caller',
    youLabel: 'You',
    safeReply: 'Safe reply',
    riskyReply: 'Risky reply',
    chooseReply: 'Choose your reply',
    outcomeSafeTitle: 'Outcome: You stayed safe',
    outcomeScammedTitle: 'Outcome: You fell for the scam',
    outcomeSafeFeedback: 'You protected your accounts and ended the scam call safely.',
    outcomeScammedFeedback: 'The scammer succeeded. Review the risky replies in the chat to see where to hang up.',
    mistake: 'Risky reply “{reply}”: {explanation}',
  },

  resultScreen: {
    heading: 'Simulation complete',
    scoreOutOf: '{score} / {max} points',
    scoreProgressLabel: 'Simulation score',
    messagePerfect: 'Excellent work! You recognized every scam tactic in this simulation.',
    messageGood: 'Good job. Review the mistakes below so you can spot every red flag next time.',
    messagePractice: 'Scammers rely on speed and pressure. Review the mistakes and tips below, then try again.',
    mistakesHeading: 'Review of mistakes',
    noMistakes: 'No mistakes — you handled every scenario safely!',
    scenarioZeroPoints: '0 / 10 points',
    tipsHeading: '3 protection tips to remember',
    replay: 'Replay simulation',
    allSimulations: 'All simulations',
    viewProgress: 'View progress',
  },

  progressPage: {
    eyebrow: 'TRAINING RECORD',
    title: 'Your progress',
    intro: 'Track your scores across all three Qorgau simulations. Replaying a simulation updates its score.',
    totalScoreLabel: 'Total score',
    totalScoreValue: '{score} / {max}',
    totalScoreProgressLabel: 'Total score progress',
    completedLabel: 'Simulations completed',
    completedValue: '{completed} of {total}',
    resultsHeading: 'Simulation results',
    completed: 'Completed',
    notCompleted: 'Not completed',
    scoreValue: '{score} / {max}',
    start: 'Start',
    replay: 'Replay',
    resetButton: 'Reset progress',
    resetConfirmText: 'Reset all saved scores? This cannot be undone.',
    resetConfirmYes: 'Yes, reset progress',
    resetConfirmCancel: 'Cancel',
    resetDone: 'Your progress has been reset.',
  },

  notFound: {
    eyebrow: 'ERROR / 404',
    title: 'Page not found',
    text: 'The page you are looking for does not exist.',
    backHome: 'Go to the home page',
  },
}

export default en
