// The same thing in both apps, for the named-values table. The web's half is a rule in a stylesheet and the Mac's is a line
// of Swift, both read from the code, so the table says what is there now. `apple` is a control the Mac takes from Apple:
// its size is Apple's, not ours, and the number was measured on macOS 26 in the picture form-new-light.png (Dec 24 2026).
// `like` finds the places the Mac uses it.
const SWIFT = 'ios/TeacherDesk/Sources/TeacherDesk/';
const BUTTON = 'ui/Button.module.css';
const FIELD = 'ui/Field.module.css';
const FORM = 'features/new-assessment/web/NewAssessment.module.css';

/** `web`: [file, selector, property]. `mac`: [file, pattern], whose first group is the value. */
export const SAME = [
  // Buttons
  { what: 'Main button, height', web: [BUTTON, '.main', 'height'], apple: '24px', like: 'borderedProminent' },
  { what: 'Main button, words', web: [BUTTON, '.main', 'font-weight'], apple: '400', like: 'borderedProminent' },
  { what: 'Main button, corners', web: [BUTTON, '.main', 'border-radius'], apple: '6px', like: 'borderedProminent' },
  { what: 'Main button, blue', web: [BUTTON, '.main', 'background'], apple: '#007aff', like: 'borderedProminent' },
  {
    what: 'Main button, room at each end',
    web: [BUTTON, '.main', 'padding'],
    apple: '0 12.5px',
    like: 'borderedProminent',
  },
  {
    what: 'Quiet button, height',
    web: [BUTTON, '.outline', 'height'],
    apple: '24px',
    like: 'Button\\(',
    less: 'buttonStyle',
  },
  {
    what: 'Quiet button, edge',
    web: [BUTTON, '.outline', 'border'],
    apple: 'none, a grey fill',
    like: 'Button\\(',
    less: 'buttonStyle',
  },
  {
    what: 'Quiet button, words',
    web: [BUTTON, '.outline', 'font-size'],
    apple: '13px',
    like: 'Button\\(',
    less: 'buttonStyle',
  },
  {
    what: 'Quiet button, weight',
    web: [BUTTON, '.outline', 'font-weight'],
    apple: '400',
    like: 'Button\\(',
    less: 'buttonStyle',
  },
  { what: '⋯, height', web: [BUTTON, '.more', 'height'], apple: '24px', like: 'menuIndicator\\(\\.hidden\\)' },
  // Choices
  {
    what: 'Segments, one’s words',
    web: ['ui/Segments.module.css', '.segment', 'font-size'],
    apple: '13px',
    like: 'pickerStyle\\(\\.segmented\\)',
  },
  {
    what: 'Segments, chosen one’s weight',
    web: ['ui/Segments.module.css', '.segment[data-on]', 'font-weight'],
    apple: '400',
    like: 'pickerStyle\\(\\.segmented\\)',
  },
  {
    what: 'Segments, chosen one’s fill',
    web: ['ui/Segments.module.css', '.pill', 'background'],
    apple: '#c8c8c8',
    like: 'pickerStyle\\(\\.segmented\\)',
  },
  {
    what: 'Segments, chosen one’s shadow',
    web: ['ui/Segments.module.css', '.pill', 'box-shadow'],
    apple: 'none',
    like: 'pickerStyle\\(\\.segmented\\)',
  },
  { what: 'Drop-down, height', web: ['ui/Picker.module.css', '.picker', 'height'], apple: '24px', like: 'Picker\\(' },
  {
    what: 'Drop-down, weight',
    web: ['ui/Picker.module.css', '.picker', 'font-weight'],
    apple: '400',
    like: 'Picker\\(',
  },
  {
    what: 'Drop-down on a form, height',
    web: ['ui/Labelled.module.css', '.labelled :is(input', 'height'],
    apple: '20px, and no box',
    like: 'Picker\\(',
  },
  // Boxes to type in
  {
    what: 'Box to type in, height on a form',
    web: ['ui/Stepper.module.css', '.stepper', 'height'],
    apple: '25px',
    like: 'textFieldStyle\\(\\.roundedBorder\\)',
  },
  {
    what: 'Box to type in, words',
    web: [FIELD, '.input', 'font-size'],
    apple: '13px',
    like: 'textFieldStyle\\(\\.roundedBorder\\)',
  },
  {
    what: 'Box to type in, corners',
    web: [FIELD, '.input', 'border-radius'],
    apple: '6px',
    like: 'textFieldStyle\\(\\.roundedBorder\\)',
  },
  {
    what: 'Box to type in, room inside',
    web: [FIELD, '.input', 'padding'],
    apple: '0 6.5px',
    like: 'textFieldStyle\\(\\.roundedBorder\\)',
  },
  {
    what: 'Search box, height',
    web: ['ui/SearchBox.module.css', '.field', 'height'],
    apple: '25px',
    like: 'TextField\\("Search|searchable',
  },
  {
    what: 'Search box, words',
    web: ['ui/SearchBox.module.css', '.input', 'font-size'],
    apple: '13px',
    like: 'TextField\\("Search|searchable',
  },
  // The assignment creator
  {
    what: 'New Assessment, width of the form',
    web: [FORM, '.form', 'width'],
    mac: ['NewAssessment/NewAssessmentSheet.swift', /maxWidth: (\d+)/],
  },
  {
    what: 'New Assessment, title’s weight',
    web: [FORM, '.title', 'font-weight'],
    mac: ['NewAssessment/NewAssessmentSheet.swift', /Look\.textXl, weight: \.(\w+)/],
  },
  {
    what: 'New Assessment, card’s corners',
    web: ['ui/Card.module.css', '.card', 'border-radius'],
    apple: '12px',
    like: 'formStyle\\(\\.grouped\\)',
  },
  {
    what: 'New Assessment, card’s fill',
    web: ['ui/Card.module.css', '.surface', 'background'],
    apple: '#f7f7f7',
    like: 'formStyle\\(\\.grouped\\)',
  },
  {
    what: 'New Assessment, room inside a card',
    web: ['ui/Card.module.css', '.card', 'padding'],
    apple: '10px',
    like: 'formStyle\\(\\.grouped\\)',
  },
  {
    what: 'New Assessment, a card’s title',
    web: ['ui/Card.module.css', '.title', 'font-size'],
    apple: '13px',
    like: 'formStyle\\(\\.grouped\\)',
  },
  // Cards
  {
    what: 'Any card, shadow',
    web: ['ui/Card.module.css', '.surface', 'box-shadow'],
    mac: ['Parts/Paper.swift', /shadow\((.+)\)$/m],
  },
  {
    what: 'Assignment card, corners',
    web: ['features/assignments/web/AssignmentCard.module.css', '.card', 'border-radius'],
    mac: ['Assignments/WorkCardPart.swift', /cornerRadius: (Look\.\w+)/],
  },
  {
    what: 'Assignment card, shadow',
    web: ['features/assignments/web/AssignmentCard.module.css', '.card', 'box-shadow'],
    mac: ['Assignments/WorkCardPart.swift', /shadow\((.+)\)$/m],
  },
  {
    what: 'Assignment card, title’s weight',
    web: ['features/assignments/web/AssignmentCard.module.css', '.title', 'font-weight'],
    mac: ['Assignments/WorkCardPart.swift', /Look\.textLg, weight: \.(\w+)/],
  },
  {
    what: 'Module folder, corners',
    web: ['features/assignments/web/Assignments.module.css', '.folder', 'border-radius'],
    mac: ['Assignments/FolderPart.swift', /cornerRadius: (Look\.\w+)/],
  },
  // The frame
  {
    what: 'Student list, width',
    web: ['app/Sidebar.module.css', '.sidebar', 'width'],
    mac: ['Frame/DeskWindow.swift', /ideal: (\d+)/],
  },
  {
    what: 'Student list, a row’s name',
    web: ['app/Sidebar.module.css', '.name', 'font-size'],
    mac: ['Frame/Sidebar.swift', /row\.student\.name\)\.font\(\.system\(size: (Look\.\w+)/],
  },
  {
    what: 'Demo Mode pill, height',
    web: ['app/DemoMenu.module.css', '.pill', 'height'],
    mac: ['Frame/TopBar.swift', /frame\(height: (\d+)\)/],
  },
  // Small parts
  {
    what: 'Student’s picture, width',
    web: ['ui/StudentPicture.module.css', '.picture', 'width'],
    mac: ['Parts/StudentPicture.swift', /isLarge \? 44 : (\d+)/],
  },
  {
    what: 'Level badge, corners',
    web: ['ui/LevelBadge.module.css', '.badge', 'border-radius'],
    mac: ['Parts/LevelBadge.swift', /cornerRadius: (Look\.\w+)/],
  },
  {
    what: 'Filter chip, height',
    web: ['ui/FilterChips.module.css', '.chip', 'height'],
    mac: ['Parts/FilterChips.swift', /frame\(height: (\d+)\)/],
  },
  {
    what: 'Filter chip, corners',
    web: ['ui/FilterChips.module.css', '.chip', 'border-radius'],
    mac: ['Parts/FilterChips.swift', /cornerRadius: ([\w.]+)/],
  },
  {
    what: 'Undo message, corners',
    web: ['ui/UndoMessage.module.css', '.message', 'border-radius'],
    mac: ['Parts/UndoMessage.swift', /in: \.rect\(cornerRadius: (Look\.radius)\)/],
  },
  {
    what: 'Undo message, words',
    web: ['ui/UndoMessage.module.css', '.message', 'font-size'],
    mac: ['Parts/UndoMessage.swift', /\n {4}\.font\(\.system\(size: (Look\.\w+)/],
  },
  {
    what: 'Undo message, shadow',
    web: ['ui/UndoMessage.module.css', '.message', 'box-shadow'],
    mac: ['Parts/UndoMessage.swift', /shadow\((.+)\)$/m],
  },
  {
    what: 'Pick list, a line’s corners',
    web: ['ui/Options.module.css', '.menu .line', 'border-radius'],
    mac: ['Parts/PickList.swift', /cornerRadius: (\d+)\)\)\n/],
  },
  {
    what: 'Hover card, wait before it shows',
    web: 'ui/useResting.ts:REST = (\\d+)',
    mac: ['Parts/HoverCard.swift', /milliseconds\((\d+)\)/],
    unit: 'ms',
  },
  // Motion
  {
    what: 'Side panel, how it opens',
    web: ['ui/SidePanel.module.css', '.room', 'transition'],
    apple: 'Apple’s inspector: its own time and curve',
    like: 'inspector\\(',
  },
  {
    what: 'Student list, how it slides',
    web: ['app/Frame.module.css', '.list', 'transition'],
    apple: 'Apple’s sidebar: its own time and curve',
    like: 'NavigationSplitView',
  },
  {
    what: 'Any button, as it is pressed',
    web: ['ui/Button.module.css', '.main:active:where(:not(:disabled))', 'transform'],
    apple: 'none: it darkens',
    like: 'borderedProminent',
  },
  {
    what: 'Segments, the pill’s slide',
    web: 'ui/Segments.tsx:duration: (\\d+)',
    apple: 'none',
    like: 'pickerStyle\\(\\.segmented\\)',
    unit: 'ms',
  },
  {
    what: 'A box, how it comes up',
    web: ['ui/Box.module.css', '.behind', 'animation'],
    apple: 'Apple’s sheet: its own time and curve',
    like: '\\.sheet\\(',
  },
];
export const swiftFile = file => SWIFT + file;
