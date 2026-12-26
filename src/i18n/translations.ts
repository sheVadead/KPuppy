export type Language = 'en' | 'ru' | 'uk' | 'de'

export const LANGUAGES: { id: Language; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'ru', label: 'Русский' },
  { id: 'uk', label: 'Українська' },
  { id: 'de', label: 'Deutsch' },
]

export function isLanguage(value: string | null | undefined): value is Language {
  return value === 'en' || value === 'ru' || value === 'uk' || value === 'de'
}

export interface Translations {
  // App
  appName: string
  loading: string
  loadingContent: string

  // Menu
  menuHome: string
  menuSearch: string
  menuMyCinema: string
  cinMood: string
  cinAny: string
  cinLight: string
  cinTense: string
  cinMystery: string
  cinPast: string
  cinReplace: string
  cinApply: string
  cinPrev: string
  cinOptions: string
  cinTime: string
  cinUntil: string
  cinEnds: string
  cinTomorrow: string
  cinOver: string
  cinNoTime: string
  cinCheck: string
  cinUnlimited: string
  cinRate: string
  cinLove: string
  cinLike: string
  cinDislike: string
  cinRemove: string
  cinTaste: string
  cinRatings: string
  cinReset: string
  cinReason: string
  cinNoTaste: string
  cinGenreFirst: string
  cinPair: string
  cinViewer: string
  cinYes: string
  cinSkip: string
  cinPass: string
  cinReady: string
  cinMatches: string
  cinNone: string
  cinRandom: string
  cinAgain: string
  cinLeave: string
  cinExit: string
  cinSpare: string
  cinLate: string
  cinemaType: string
  cinemaOpen: string
  cinemaDetails: string
  cinemaNext: string
  cinemaSeen: string
  cinemaHide: string
  cinemaUndo: string
  cinemaMarkedSeen: string
  cinemaMarkedHidden: string
  cinemaMore: string
  cinemaEmpty: string
  menuContinue: string
  menuNewEpisodes: string
  menuWatching: string
  menuBookmarks: string
  menuCollections: string
  menuHistory: string
  menuMovies: string
  menuSeries: string
  menuConcerts: string
  menu3D: string
  menuDocs: string
  menuTvShows: string
  menuLiveTV: string
  menuSettings: string
  menuProfile: string

  // Categories
  categoryMovies: string
  categorySeries: string
  categoryConcerts: string
  category3D: string
  categoryDocs: string
  categoryTvShows: string
  categoryContinueWatching: string

  // Main Screen
  popularMovies: string
  newMovies: string
  popularSeries: string
  newSeries: string
  newConcerts: string
  new3D: string
  newDocs: string
  newDocuseries: string
  newTvShows: string

  // Search
  searchPlaceholder: string
  searchHint: string
  searchNoResults: string
  searchResults: string

  // Item Details
  play: string
  startWatching: string
  allWatched: string
  seasons: string
  season: string
  episode: string
  episodes: string
  videoVersion: string
  videoVersions: string
  previousEpisode: string
  nextEpisode: string
  toggleWatchedHint: string
  markWatched: string
  markUnwatched: string
  director: string
  cast: string
  country: string
  fullInfo: string
  backToSummary: string
  synopsis: string
  hourShort: string
  minuteShort: string
  typeMovie: string
  typeSeries: string
  typeDocumentary: string
  typeDocuseries: string
  typeTvShow: string
  typeConcert: string
  type3D: string

  // Settings
  settings: string
  clientSettings: string
  localSettings: string
  support4k: string
  supportHevc: string
  supportHdr: string
  supportSsl: string
  mixedPlaylist: string
  server: string
  streaming: string
  language: string
  on: string
  off: string
  notSelected: string
  saving: string

  // Profile
  profile: string
  subscription: string
  subscriptionActive: string
  subscriptionInactive: string
  expires: string
  daysLeft: string
  logout: string

  // Auth
  authTitle: string
  authInstructions: string
  authVisit: string
  authEnterCode: string
  authWaiting: string

  playbackFailed: string

  // Errors
  errorLoading: string
  errorNoItems: string
  retry: string
  noSeasonsAvailable: string
  newEpisodesCount: string

  // Common
  loadingMore: string

  // Quality
  quality: string
  qualityAuto: string
  quality4k: string
  quality1080p: string
  quality720p: string
  quality480p: string

  // Audio/Subtitles
  audio: string
  subtitles: string
  subtitlesOff: string
  subtitlesFailed: string
  original: string

  // Player
  player: string
  playerNative: string
  playerBuiltin: string

  // Bookmarks
  addToBookmarks: string
  removeFromBookmarks: string
  createFolder: string
  deleteFolder: string
  newFolderName: string
  confirmDelete: string
  collectionsShuffle: string
  collectionsPageDown: string
  collectionsJumpTop: string
  collectionsSortAz: string
  bookmarkAdded: string
  bookmarkRemoved: string

  // Similar
  similar: string
  similarSpirit: string
  seeAll: string

  // Trailer
  trailer: string

  // Watchlist
  addToWatchlist: string
  removeFromWatchlist: string

  // Filters
  genre: string
  allGenres: string
  allCountries: string
  allTypes: string
  type: string
  sort: string
  sortNewest: string
  sortRating: string
  sortViews: string
  sortYear: string
  sortTitle: string
  year: string
  allYears: string
  filter4k: string
  allQualities: string
  filterKp: string
  filterImdb: string
  ratingAny: string
  ratingFrom6: string
  ratingFrom7: string
  ratingFrom8: string
  filterFinished: string
  finishedAny: string
  finishedOnly: string
  searchField: string
  searchFieldAny: string
  searchFieldTitle: string
  searchFieldActor: string
  searchFieldDirector: string
  applyRecommendedSettings: string
  recommendedSettingsApplied: string

  // Home screen
  showContinueWatching: string
  pinSideMenu: string
  freshMovies: string
  freshSeries: string
  // area:home
  /** Placeholders: {n}, {total} */
  homeShelfCount: string
  /** Placeholder: {time} */
  homeTimeLeft: string
  homeContinueHint: string
  homeKinopoisk: string
  homeLikes: string

  // area:item
  itemMore: string
  itemResumeFrom: string
  itemBookmark: string
  itemWatched: string
  itemMinutesLeft: string
  itemNoFolders: string
  itemClose: string
  itemMorePeople: string

  // area:player
  subtitlesMain: string
  subtitlesAdditional: string
  subtitlesRetry: string
  playerPlay: string
  playerPause: string
  playerQuality: string
  playerNextEpisode: string
  playerBack: string
  playerErrorTitle: string
  playerErrorNetwork: string
  playerErrorFormat: string
  playerErrorUnknown: string
  subtitlesTrack: string
  subtitlesLook: string
  subtitlesSample: string
  subtitlesSize: string
  subtitlesSizeSmall: string
  subtitlesSizeNormal: string
  subtitlesSizeLarge: string
  subtitlesSizeHuge: string
  subtitlesColor: string
  subtitlesColorWhite: string
  subtitlesColorYellow: string
  subtitlesColorGrey: string
  subtitlesBackground: string
  subtitlesBackgroundNone: string
  subtitlesBackgroundNormal: string
  subtitlesBackgroundSolid: string
  subtitlesPosition: string
  subtitlesPositionLow: string
  subtitlesPositionNormal: string
  subtitlesPositionHigh: string
  subtitlesPositionHigher: string
  subtitlesShift: string
  subtitlesShiftMain: string
  subtitlesShiftAdditional: string
  subtitlesShiftNone: string
  subtitlesLater: string
  subtitlesEarlier: string
  trackAlways: string
  defaultAudio: string
  defaultAudioFirst: string
  defaultSubtitles: string

  // area:catalog
  catalogFilters: string
  catalogQuality: string
  catalogReset: string
  catalogResetFilters: string
  catalogEmpty: string
  catalogTotal: string
  catalogFound: string
  catalogOpenMenu: string
  catalogNoNewEpisodes: string
  catalogHistoryEmpty: string
  catalogHistoryDelete: string
  catalogHistoryDone: string
  catalogHistoryPick: string
  catalogHistoryConfirm: string
  catalogDelete: string
  catalogCancel: string
  catalogDeleteFailed: string
  catalogSearchPlaceholder: string
  catalogRecent: string
  catalogRemove: string
  catalogBestMatch: string
  catalogMoreFailed: string

  // area:sections
  sectionsCancel: string
  sectionsBackHint: string
  sectionsActionFailed: string
  cinemaTicket: string
  cinemaDrawing: string
  cinemaLoosen: string
  collectionsBack: string
  bookmarksRemoveItem: string
  bookmarksRemoveHint: string
  bookmarksRemoveConfirm: string
  bookmarksEmptyFolder: string
  bookmarksBack: string
  bookmarksNameHint: string
  bookmarksCreate: string
  logoutConfirm: string
  logoutConfirmText: string
  authScan: string
  authExpired: string
  authFailed: string
  authNewCode: string
}

const en: Translations = {
  cinLate: 'Over time limit',
  cinSpare: 'To spare',
  cinExit: 'End round',
  cinLeave: 'End round and discard votes?',
  cinAgain: 'New round',
  cinRandom: 'Pick a random match',
  cinNone: 'No matches this time',
  cinMatches: 'Matches',
  cinReady: 'Ready',
  cinPass: 'Pass the remote',
  cinSkip: 'Pass',
  cinYes: 'Want to watch',
  cinViewer: 'Viewer',
  cinPair: 'Choose together',
  cinGenreFirst: 'Your genre filter takes priority',
  cinNoTaste: 'No favourite genre yet. Rate films under More.',
  cinReason: 'Based on your ratings',
  cinReset: 'Clear all ratings?',
  cinRatings: 'My ratings',
  cinTaste: 'My taste',
  cinRemove: 'Remove rating',
  cinDislike: 'Disliked it',
  cinLike: 'Liked it',
  cinLove: 'Love it',
  cinRate: 'Rate film',
  cinUnlimited: 'No time limit',
  cinCheck: 'Check more',
  cinNoTime: 'No film fits in this batch',
  cinOver: 'Past your deadline. Play anyway?',
  cinTomorrow: 'tomorrow',
  cinEnds: 'From start · ends at',
  cinUntil: 'Finish by',
  cinTime: 'Time',
  cinOptions: 'More',
  cinPrev: 'Previous ticket',
  cinApply: 'Apply',
  cinReplace: 'Change for this session?',
  cinPast: 'Nostalgia',
  cinMystery: 'Solve a mystery',
  cinTense: 'Suspense',
  cinLight: 'Light-hearted',
  cinAny: 'Any mood',
  cinMood: 'Mood',
  appName: 'KPuppy',
  loading: 'Loading...',
  loadingContent: 'Loading content...',

  menuHome: 'Home',
  menuSearch: 'Search',
  menuMyCinema: 'My Cinema',
  cinemaType: 'What',
  cinemaOpen: 'Open',
  cinemaDetails: 'Details',
  cinemaNext: 'Another ticket',
  cinemaSeen: 'Seen it',
  cinemaHide: 'Don’t suggest',
  cinemaUndo: 'Undo',
  cinemaMarkedSeen: 'marked as seen',
  cinemaMarkedHidden: 'won’t be suggested',
  cinemaMore: 'More for these filters',
  cinemaEmpty: 'Nothing left for these filters. Try loosening them.',
  menuContinue: 'Continue',
  menuNewEpisodes: 'New Episodes',
  menuWatching: "I'm Watching",
  menuBookmarks: 'Bookmarks',
  menuCollections: 'Collections',
  menuHistory: 'History',
  menuMovies: 'Movies',
  menuSeries: 'Series',
  menuConcerts: 'Concerts',
  menu3D: '3D',
  menuDocs: 'Docs',
  menuTvShows: 'TV Shows',
  menuLiveTV: 'Live TV',
  menuSettings: 'Settings',
  menuProfile: 'Profile',

  categoryMovies: 'Movies',
  categorySeries: 'Series',
  categoryConcerts: 'Concerts',
  category3D: '3D',
  categoryDocs: 'Documentaries',
  categoryTvShows: 'TV Shows',
  categoryContinueWatching: 'Continue Watching',

  popularMovies: 'Popular Movies',
  newMovies: 'New Movies',
  popularSeries: 'Popular Series',
  newSeries: 'New Series',
  newConcerts: 'New Concerts',
  new3D: 'New 3D',
  newDocs: 'New Documentaries',
  newDocuseries: 'New Docuseries',
  newTvShows: 'New TV Shows',

  searchPlaceholder: 'Search...',
  searchHint: 'Type to search',
  searchNoResults: 'No results found',
  searchResults: 'Search Results',

  play: 'Play',
  startWatching: 'Start watching',
  allWatched: 'All watched',
  seasons: 'Seasons',
  season: 'Season',
  episode: 'Episode',
  episodes: 'Episodes',
  videoVersion: 'Version',
  videoVersions: 'Versions',
  previousEpisode: 'Previous',
  nextEpisode: 'Next',
  toggleWatchedHint: 'Green — mark watched / unwatched',
  markWatched: 'Mark as watched',
  markUnwatched: 'Remove watched mark',
  director: 'Director',
  cast: 'Cast',
  country: 'Country',
  fullInfo: 'Full information',
  backToSummary: 'Back to overview',
  synopsis: 'Synopsis',
  hourShort: 'h',
  minuteShort: 'min',
  typeMovie: 'Movie',
  typeSeries: 'Series',
  typeDocumentary: 'Documentary',
  typeDocuseries: 'Docuseries',
  typeTvShow: 'TV show',
  typeConcert: 'Concert',
  type3D: '3D',

  settings: 'Settings',
  clientSettings: 'Streaming',
  localSettings: 'Application',
  support4k: '4K Support',
  supportHevc: 'HEVC/H.265',
  supportHdr: 'HDR',
  supportSsl: 'SSL/HTTPS',
  mixedPlaylist: 'Mixed Playlist',
  server: 'Server',
  streaming: 'Streaming',
  language: 'Language',
  on: 'On',
  off: 'Off',
  notSelected: 'Not selected',
  saving: 'Saving...',

  profile: 'Profile',
  subscription: 'Subscription',
  subscriptionActive: 'Active',
  subscriptionInactive: 'Inactive',
  expires: 'Expires',
  daysLeft: 'days left',
  logout: 'Logout',

  authTitle: 'Sign In',
  authInstructions: 'To sign in, visit:',
  authVisit: 'kino.watch/device',
  authEnterCode: 'Enter the code:',
  authWaiting: 'Waiting for authorization...',

  playbackFailed: 'Could not start playback. Try again or pick another quality.',
  errorLoading: 'Failed to load',
  errorNoItems: 'No items found',
  retry: 'Retry',
  noSeasonsAvailable: 'No seasons available',
  newEpisodesCount: 'new',

  loadingMore: 'Loading more...',

  quality: 'Video Quality',
  qualityAuto: 'Auto (Best)',
  quality4k: '4K (2160p)',
  quality1080p: 'Full HD (1080p)',
  quality720p: 'HD (720p)',
  quality480p: 'SD (480p)',

  audio: 'Audio',
  subtitles: 'Subtitles',
  subtitlesOff: 'Off',
  subtitlesFailed: 'failed to load',
  original: 'Original',

  player: 'Player',
  playerNative: 'Native (webOS)',
  playerBuiltin: 'Built-in',

  addToBookmarks: 'Add to Bookmarks',
  removeFromBookmarks: 'Remove from Bookmarks',
  createFolder: 'Create Folder',
  deleteFolder: 'Delete Folder',
  newFolderName: 'New Folder',
  confirmDelete: 'Delete this folder?',
  collectionsShuffle: 'Shuffle',
  collectionsPageDown: 'Page down',
  collectionsJumpTop: 'Jump to top',
  collectionsSortAz: 'A–Z',
  bookmarkAdded: 'Added to bookmarks',
  bookmarkRemoved: 'Removed from bookmarks',

  similar: 'Similar',
  similarSpirit: 'Similar in spirit',
  seeAll: 'See all',
  trailer: 'Trailer',

  addToWatchlist: 'Want to Watch',
  removeFromWatchlist: 'Remove from Watchlist',

  genre: 'Genre',
  allGenres: 'All Genres',
  allCountries: 'All Countries',
  allTypes: 'All Types',
  type: 'Type',
  sort: 'Sort',
  sortNewest: 'Newest',
  sortRating: 'Rating',
  sortViews: 'Views',
  sortYear: 'Year',
  sortTitle: 'Title',
  year: 'Year',
  allYears: 'All Years',
  filter4k: '4K only',
  allQualities: 'All Qualities',
  filterKp: 'Kinopoisk',
  filterImdb: 'IMDb',
  ratingAny: 'Any',
  ratingFrom6: '6+',
  ratingFrom7: '7+',
  ratingFrom8: '8+',
  filterFinished: 'Status',
  finishedAny: 'All',
  finishedOnly: 'Finished',
  searchField: 'Search in',
  searchFieldAny: 'Anywhere',
  searchFieldTitle: 'Title',
  searchFieldActor: 'Actor',
  searchFieldDirector: 'Director',
  applyRecommendedSettings: 'Apply Recommended Device Settings',
  recommendedSettingsApplied: 'Recommended settings applied',

  showContinueWatching: 'Show Continue Watching on Home',
  pinSideMenu: 'Keep side menu expanded',
  freshMovies: 'Fresh Movies',
  freshSeries: 'Fresh Series',
  // area:home
  homeShelfCount: '{n} of {total}',
  homeTimeLeft: '{time} left',
  homeContinueHint: 'OK — resume, ↑ — details',
  homeKinopoisk: 'Kinopoisk',
  homeLikes: 'liked it',

  // area:item
  itemMore: 'More',
  itemResumeFrom: 'from {time}',
  itemBookmark: 'Add to Bookmarks',
  itemWatched: 'watched',
  itemMinutesLeft: '{n} min left',
  itemNoFolders: 'You have no bookmark folders yet. Create one in the Bookmarks section.',
  itemClose: 'Close',
  itemMorePeople: 'More',

  // area:player
  subtitlesMain: 'Main',
  subtitlesAdditional: 'Additional',
  subtitlesRetry: 'press OK to try again',
  playerPlay: 'Play',
  playerPause: 'Pause',
  playerQuality: 'Quality',
  playerNextEpisode: 'Next episode',
  playerBack: 'Back',
  playerErrorTitle: 'This video will not play',
  playerErrorNetwork: 'No connection to the video server. Check the internet and try again.',
  playerErrorFormat: 'The TV could not play this video. Try again or pick another quality.',
  playerErrorUnknown: 'Something went wrong during playback. Try again.',
  subtitlesTrack: 'Track',
  subtitlesLook: 'Settings',
  subtitlesSample: 'This is how subtitles will look',
  subtitlesSize: 'Size',
  subtitlesSizeSmall: 'Small',
  subtitlesSizeNormal: 'Normal',
  subtitlesSizeLarge: 'Large',
  subtitlesSizeHuge: 'Very large',
  subtitlesColor: 'Colour',
  subtitlesColorWhite: 'White',
  subtitlesColorYellow: 'Yellow',
  subtitlesColorGrey: 'Grey',
  subtitlesBackground: 'Background',
  subtitlesBackgroundNone: 'None',
  subtitlesBackgroundNormal: 'Translucent',
  subtitlesBackgroundSolid: 'Solid',
  subtitlesPosition: 'Position',
  subtitlesPositionLow: 'Lowest',
  subtitlesPositionNormal: 'Low',
  subtitlesPositionHigh: 'Higher',
  subtitlesPositionHigher: 'Highest',
  subtitlesShift: 'Timing',
  subtitlesShiftMain: 'Main timing',
  subtitlesShiftAdditional: 'Additional timing',
  subtitlesShiftNone: 'No shift',
  subtitlesLater: 's later',
  subtitlesEarlier: 's earlier',
  trackAlways: 'Use for all titles',
  defaultAudio: 'Default audio',
  defaultAudioFirst: 'First available',
  defaultSubtitles: 'Default subtitles',

  // area:catalog
  catalogFilters: 'Filters',
  catalogQuality: 'Quality',
  catalogReset: 'Reset',
  catalogResetFilters: 'Reset filters',
  catalogEmpty: 'Nothing matches these filters',
  catalogTotal: 'Total',
  catalogFound: 'Found',
  catalogOpenMenu: 'Open menu',
  catalogNoNewEpisodes: 'No new episodes',
  catalogHistoryEmpty: 'Nothing watched yet',
  catalogHistoryDelete: 'Delete from history',
  catalogHistoryDone: 'Finish deleting',
  catalogHistoryPick: 'OK on a title deletes it from history',
  catalogHistoryConfirm: 'Delete from history?',
  catalogDelete: 'Delete',
  catalogCancel: 'Cancel',
  catalogDeleteFailed: 'Could not delete. Try again.',
  catalogSearchPlaceholder: 'Title, actor or director',
  catalogRecent: 'Recent searches',
  catalogRemove: 'Remove',
  catalogBestMatch: 'Best match',
  catalogMoreFailed: 'Could not load more. Press Down to retry.',

  // area:sections
  sectionsCancel: 'Cancel',
  sectionsBackHint: 'Back opens the menu',
  sectionsActionFailed: 'That did not work. Try again.',
  cinemaTicket: 'Ticket',
  cinemaDrawing: 'Drawing a ticket...',
  cinemaLoosen: 'Loosen filters',
  collectionsBack: 'To collections',
  bookmarksRemoveItem: 'Remove from folder',
  bookmarksRemoveHint: 'Choose a title and press OK. Back cancels.',
  bookmarksRemoveConfirm: 'Remove this title from the folder?',
  bookmarksEmptyFolder: 'This folder is empty',
  bookmarksBack: 'To folders',
  bookmarksNameHint: 'OK opens the keyboard',
  bookmarksCreate: 'Create',
  logoutConfirm: 'Sign out?',
  logoutConfirmText: 'To sign in again you will need a new code and a phone or computer.',
  authScan: 'Or scan with a phone camera',
  authExpired: 'The code has expired',
  authFailed: 'Could not sign in',
  authNewCode: 'Get a new code',
}

const ru: Translations = {
  cinLate: 'Лимит превышен',
  cinSpare: 'В запасе',
  cinExit: 'Завершить раунд',
  cinLeave: 'Выйти и сбросить голоса?',
  cinAgain: 'Новый раунд',
  cinRandom: 'Случайный из совпадений',
  cinNone: 'Совпадений пока нет',
  cinMatches: 'Совпадения',
  cinReady: 'Начать',
  cinPass: 'Передайте пульт',
  cinSkip: 'Пропустить',
  cinYes: 'Хочу смотреть',
  cinViewer: 'Зритель',
  cinPair: 'Выбрать вдвоём',
  cinGenreFirst: 'Приоритет у выбранного вами жанра',
  cinNoTaste: 'Пока нет любимого жанра. Оценивайте фильмы в меню «Ещё».',
  cinReason: 'По вашим оценкам',
  cinReset: 'Удалить все оценки?',
  cinRatings: 'Мои оценки',
  cinTaste: 'По моему вкусу',
  cinRemove: 'Снять оценку',
  cinDislike: 'Не понравилось',
  cinLike: 'Понравилось',
  cinLove: 'Люблю',
  cinRate: 'Оценить фильм',
  cinUnlimited: 'Без ограничения',
  cinCheck: 'Проверить ещё',
  cinNoTime: 'В этой партии нет подходящих фильмов',
  cinOver: 'Не успеете к выбранному времени. Смотреть?',
  cinTomorrow: 'завтра',
  cinEnds: 'С начала · конец в',
  cinUntil: 'Закончить до',
  cinTime: 'Время',
  cinOptions: 'Ещё',
  cinPrev: 'Предыдущий',
  cinApply: 'Применить',
  cinReplace: 'Заменить на этот сеанс?',
  cinPast: 'Ностальгия',
  cinMystery: 'Разгадать тайну',
  cinTense: 'Держит в напряжении',
  cinLight: 'Лёгкое',
  cinAny: 'Любое настроение',
  cinMood: 'Настроение',
  appName: 'KPuppy',
  loading: 'Загрузка...',
  loadingContent: 'Загрузка контента...',

  menuHome: 'Главная',
  menuSearch: 'Поиск',
  menuMyCinema: 'Мой кинозал',
  cinemaType: 'Что',
  cinemaOpen: 'Открыть',
  cinemaDetails: 'Подробнее',
  cinemaNext: 'Другой билет',
  cinemaSeen: 'Уже видел',
  cinemaHide: 'Не предлагать',
  cinemaUndo: 'Вернуть',
  cinemaMarkedSeen: 'отмечено как просмотренное',
  cinemaMarkedHidden: 'больше не предложу',
  cinemaMore: 'Ещё по этим условиям',
  cinemaEmpty: 'По этим условиям ничего не осталось. Ослабьте фильтры.',
  menuContinue: 'Продолжить',
  menuNewEpisodes: 'Новые эпизоды',
  menuWatching: 'Я смотрю',
  menuBookmarks: 'Закладки',
  menuCollections: 'Подборки',
  menuHistory: 'История',
  menuMovies: 'Фильмы',
  menuSeries: 'Сериалы',
  menuConcerts: 'Концерты',
  menu3D: '3D',
  menuDocs: 'Документальные',
  menuTvShows: 'ТВ-шоу',
  menuLiveTV: 'Прямой эфир',
  menuSettings: 'Настройки',
  menuProfile: 'Профиль',

  categoryMovies: 'Фильмы',
  categorySeries: 'Сериалы',
  categoryConcerts: 'Концерты',
  category3D: '3D',
  categoryDocs: 'Документальные',
  categoryTvShows: 'ТВ-шоу',
  categoryContinueWatching: 'Продолжить просмотр',

  popularMovies: 'Популярные фильмы',
  newMovies: 'Новые фильмы',
  popularSeries: 'Популярные сериалы',
  newSeries: 'Новые сериалы',
  newConcerts: 'Новые концерты',
  new3D: 'Новое 3D',
  newDocs: 'Новые документальные',
  newDocuseries: 'Новые докусериалы',
  newTvShows: 'Новые ТВ-шоу',

  searchPlaceholder: 'Поиск...',
  searchHint: 'Введите запрос',
  searchNoResults: 'Ничего не найдено',
  searchResults: 'Результаты поиска',

  play: 'Смотреть',
  startWatching: 'Начать просмотр',
  allWatched: 'Всё просмотрено',
  seasons: 'Сезоны',
  season: 'Сезон',
  episode: 'Серия',
  episodes: 'Серии',
  videoVersion: 'Версия',
  videoVersions: 'Версии',
  previousEpisode: 'Предыдущая',
  nextEpisode: 'Следующая',
  toggleWatchedHint: 'Зелёная — отметить просмотренным',
  markWatched: 'Отметить просмотр',
  markUnwatched: 'Снять отметку просмотра',
  director: 'Режиссёр',
  cast: 'В ролях',
  country: 'Страна',
  fullInfo: 'Полная информация',
  backToSummary: 'К основному экрану',
  synopsis: 'Описание',
  hourShort: 'ч',
  minuteShort: 'мин',
  typeMovie: 'Фильм',
  typeSeries: 'Сериал',
  typeDocumentary: 'Документальный фильм',
  typeDocuseries: 'Документальный сериал',
  typeTvShow: 'ТВ-шоу',
  typeConcert: 'Концерт',
  type3D: '3D',

  settings: 'Настройки',
  clientSettings: 'Воспроизведение',
  localSettings: 'Приложение',
  support4k: 'Поддержка 4K',
  supportHevc: 'HEVC/H.265',
  supportHdr: 'HDR',
  supportSsl: 'SSL/HTTPS',
  mixedPlaylist: 'Смешанный плейлист',
  server: 'Сервер',
  streaming: 'Тип потока',
  language: 'Язык',
  on: 'Вкл',
  off: 'Выкл',
  notSelected: 'Не выбрано',
  saving: 'Сохранение...',

  profile: 'Профиль',
  subscription: 'Подписка',
  subscriptionActive: 'Активна',
  subscriptionInactive: 'Неактивна',
  expires: 'Истекает',
  daysLeft: 'дней осталось',
  logout: 'Выйти',

  authTitle: 'Вход',
  authInstructions: 'Для входа перейдите на:',
  authVisit: 'kino.watch/device',
  authEnterCode: 'Введите код:',
  authWaiting: 'Ожидание авторизации...',

  playbackFailed: 'Не удалось запустить видео. Попробуйте ещё раз или выберите другое качество.',
  errorLoading: 'Ошибка загрузки',
  errorNoItems: 'Ничего не найдено',
  retry: 'Повторить',
  noSeasonsAvailable: 'Сезоны недоступны',
  newEpisodesCount: 'новых',

  loadingMore: 'Загрузка...',

  quality: 'Качество видео',
  qualityAuto: 'Авто (лучшее)',
  quality4k: '4K (2160p)',
  quality1080p: 'Full HD (1080p)',
  quality720p: 'HD (720p)',
  quality480p: 'SD (480p)',

  audio: 'Озвучка',
  subtitles: 'Субтитры',
  subtitlesOff: 'Выкл',
  subtitlesFailed: 'не удалось загрузить',
  original: 'Оригинал',

  player: 'Плеер',
  playerNative: 'Нативный (webOS)',
  playerBuiltin: 'Встроенный',

  addToBookmarks: 'Добавить в закладки',
  removeFromBookmarks: 'Удалить из закладок',
  createFolder: 'Создать папку',
  deleteFolder: 'Удалить папку',
  newFolderName: 'Новая папка',
  confirmDelete: 'Удалить эту папку?',
  collectionsShuffle: 'Перемешать',
  collectionsPageDown: 'Страница вниз',
  collectionsJumpTop: 'В начало',
  collectionsSortAz: 'А–Я',
  bookmarkAdded: 'Добавлено в закладки',
  bookmarkRemoved: 'Удалено из закладок',

  similar: 'Похожее',
  similarSpirit: 'Похоже по духу',
  seeAll: 'Смотреть все',
  trailer: 'Трейлер',

  addToWatchlist: 'Буду смотреть',
  removeFromWatchlist: 'Убрать из списка',

  genre: 'Жанр',
  allGenres: 'Все жанры',
  allCountries: 'Все страны',
  allTypes: 'Все типы',
  type: 'Тип',
  sort: 'Сортировка',
  sortNewest: 'Новинки',
  sortRating: 'Рейтинг',
  sortViews: 'Просмотры',
  sortYear: 'Год',
  sortTitle: 'Название',
  year: 'Год',
  allYears: 'Все годы',
  filter4k: 'Только 4K',
  allQualities: 'Любое качество',
  filterKp: 'Кинопоиск',
  filterImdb: 'IMDb',
  ratingAny: 'Любой',
  ratingFrom6: 'от 6',
  ratingFrom7: 'от 7',
  ratingFrom8: 'от 8',
  filterFinished: 'Статус',
  finishedAny: 'Все',
  finishedOnly: 'Завершённые',
  searchField: 'Искать в',
  searchFieldAny: 'Везде',
  searchFieldTitle: 'Название',
  searchFieldActor: 'Актёр',
  searchFieldDirector: 'Режиссёр',
  applyRecommendedSettings: 'Применить рекомендуемые настройки',
  recommendedSettingsApplied: 'Рекомендуемые настройки применены',

  showContinueWatching: 'Показывать «Продолжить просмотр» на главной',
  pinSideMenu: 'Не скрывать боковую панель',
  freshMovies: 'Свежие фильмы',
  freshSeries: 'Свежие сериалы',
  // area:home
  homeShelfCount: '{n} из {total}',
  homeTimeLeft: 'осталось {time}',
  homeContinueHint: 'OK — продолжить, ↑ — подробнее',
  homeKinopoisk: 'Кинопоиск',
  homeLikes: 'нравится',

  // area:item
  itemMore: 'Подробнее',
  itemResumeFrom: 'с {time}',
  itemBookmark: 'В закладки',
  itemWatched: 'просмотрено',
  itemMinutesLeft: 'осталось {n} мин',
  itemNoFolders: 'Папок пока нет. Создайте первую в разделе «Закладки».',
  itemClose: 'Закрыть',
  itemMorePeople: 'Ещё',

  // area:player
  subtitlesMain: 'Главные',
  subtitlesAdditional: 'Дополнительные',
  subtitlesRetry: 'OK — ещё раз',
  playerPlay: 'Смотреть',
  playerPause: 'Пауза',
  playerQuality: 'Качество',
  playerNextEpisode: 'Следующая серия',
  playerBack: 'Назад',
  playerErrorTitle: 'Видео не воспроизводится',
  playerErrorNetwork: 'Нет связи с видеосервером. Проверьте интернет и попробуйте ещё раз.',
  playerErrorFormat: 'Телевизор не смог воспроизвести это видео. Попробуйте ещё раз или выберите другое качество.',
  playerErrorUnknown: 'Во время воспроизведения что-то пошло не так. Попробуйте ещё раз.',
  subtitlesTrack: 'Дорожка',
  subtitlesLook: 'Настройка',
  subtitlesSample: 'Так будут выглядеть субтитры',
  subtitlesSize: 'Размер',
  subtitlesSizeSmall: 'Мелкий',
  subtitlesSizeNormal: 'Обычный',
  subtitlesSizeLarge: 'Крупный',
  subtitlesSizeHuge: 'Очень крупный',
  subtitlesColor: 'Цвет',
  subtitlesColorWhite: 'Белый',
  subtitlesColorYellow: 'Жёлтый',
  subtitlesColorGrey: 'Серый',
  subtitlesBackground: 'Фон',
  subtitlesBackgroundNone: 'Без фона',
  subtitlesBackgroundNormal: 'Полупрозрачный',
  subtitlesBackgroundSolid: 'Плотный',
  subtitlesPosition: 'Положение',
  subtitlesPositionLow: 'У самого края',
  subtitlesPositionNormal: 'Внизу',
  subtitlesPositionHigh: 'Выше',
  subtitlesPositionHigher: 'Ещё выше',
  subtitlesShift: 'Сдвиг',
  subtitlesShiftMain: 'Сдвиг главных',
  subtitlesShiftAdditional: 'Сдвиг доп.',
  subtitlesShiftNone: 'Без сдвига',
  subtitlesLater: 'с позже',
  subtitlesEarlier: 'с раньше',
  trackAlways: 'Включать везде',
  defaultAudio: 'Озвучка по умолчанию',
  defaultAudioFirst: 'Первая в списке',
  defaultSubtitles: 'Субтитры по умолчанию',

  // area:catalog
  catalogFilters: 'Фильтры',
  catalogQuality: 'Качество',
  catalogReset: 'Сбросить',
  catalogResetFilters: 'Сбросить фильтры',
  catalogEmpty: 'По этим фильтрам ничего нет',
  catalogTotal: 'Всего',
  catalogFound: 'Найдено',
  catalogOpenMenu: 'Открыть меню',
  catalogNoNewEpisodes: 'Новых серий нет',
  catalogHistoryEmpty: 'Вы ещё ничего не смотрели',
  catalogHistoryDelete: 'Удалить из истории',
  catalogHistoryDone: 'Закончить удаление',
  catalogHistoryPick: 'OK на карточке удалит её из истории',
  catalogHistoryConfirm: 'Удалить из истории?',
  catalogDelete: 'Удалить',
  catalogCancel: 'Отмена',
  catalogDeleteFailed: 'Не удалось удалить. Попробуйте ещё раз.',
  catalogSearchPlaceholder: 'Название, актёр или режиссёр',
  catalogRecent: 'Недавние запросы',
  catalogRemove: 'Убрать',
  catalogBestMatch: 'По совпадению',
  catalogMoreFailed: 'Не удалось загрузить дальше. Нажмите вниз, чтобы повторить.',

  // area:sections
  sectionsCancel: 'Отмена',
  sectionsBackHint: 'Назад — открыть меню',
  sectionsActionFailed: 'Не получилось. Попробуйте ещё раз.',
  cinemaTicket: 'Билет',
  cinemaDrawing: 'Выбираем билет...',
  cinemaLoosen: 'Ослабить фильтры',
  collectionsBack: 'К подборкам',
  bookmarksRemoveItem: 'Убрать из папки',
  bookmarksRemoveHint: 'Выберите, что убрать, и нажмите OK. Назад — отмена.',
  bookmarksRemoveConfirm: 'Убрать это из папки?',
  bookmarksEmptyFolder: 'В этой папке пока пусто',
  bookmarksBack: 'К папкам',
  bookmarksNameHint: 'OK — открыть клавиатуру',
  bookmarksCreate: 'Создать',
  logoutConfirm: 'Выйти из аккаунта?',
  logoutConfirmText: 'Чтобы войти снова, понадобятся новый код и телефон или компьютер.',
  authScan: 'Или наведите камеру телефона',
  authExpired: 'Срок действия кода истёк',
  authFailed: 'Не удалось войти',
  authNewCode: 'Получить новый код',
}

const de: Translations = {
  cinLate: 'Zeitlimit überschritten',
  cinSpare: 'Übrig',
  cinExit: 'Runde beenden',
  cinLeave: 'Runde beenden und Stimmen löschen?',
  cinAgain: 'Neue Runde',
  cinRandom: 'Zufälliger Treffer',
  cinNone: 'Keine Treffer',
  cinMatches: 'Treffer',
  cinReady: 'Bereit',
  cinPass: 'Fernbedienung weitergeben',
  cinSkip: 'Überspringen',
  cinYes: 'Ansehen',
  cinViewer: 'Person',
  cinPair: 'Zu zweit wählen',
  cinGenreFirst: 'Dein Genrefilter hat Vorrang',
  cinNoTaste: 'Noch kein Lieblingsgenre. Filme unter „Mehr“ bewerten.',
  cinReason: 'Nach deinen Bewertungen',
  cinReset: 'Alle Bewertungen löschen?',
  cinRatings: 'Meine Bewertungen',
  cinTaste: 'Mein Geschmack',
  cinRemove: 'Bewertung entfernen',
  cinDislike: 'Gefällt mir nicht',
  cinLike: 'Gefällt mir',
  cinLove: 'Lieblingsfilm',
  cinRate: 'Film bewerten',
  cinUnlimited: 'Ohne Zeitlimit',
  cinCheck: 'Weitere prüfen',
  cinNoTime: 'Kein passender Film in dieser Runde',
  cinOver: 'Endet zu spät. Trotzdem abspielen?',
  cinTomorrow: 'morgen',
  cinEnds: 'Ab Beginn · Ende um',
  cinUntil: 'Ende bis',
  cinTime: 'Zeit',
  cinOptions: 'Mehr',
  cinPrev: 'Vorheriges Ticket',
  cinApply: 'Übernehmen',
  cinReplace: 'Für diese Sitzung ändern?',
  cinPast: 'Nostalgie',
  cinMystery: 'Miträtseln',
  cinTense: 'Spannung',
  cinLight: 'Unbeschwert',
  cinAny: 'Alle Stimmungen',
  cinMood: 'Stimmung',
  appName: 'KPuppy',
  loading: 'Laden...',
  loadingContent: 'Inhalte werden geladen...',

  menuHome: 'Startseite',
  menuSearch: 'Suche',
  menuMyCinema: 'Mein Kino',
  cinemaType: 'Was',
  cinemaOpen: 'Öffnen',
  cinemaDetails: 'Details',
  cinemaNext: 'Anderes Ticket',
  cinemaSeen: 'Schon gesehen',
  cinemaHide: 'Nicht vorschlagen',
  cinemaUndo: 'Rückgängig',
  cinemaMarkedSeen: 'als gesehen markiert',
  cinemaMarkedHidden: 'wird nicht mehr vorgeschlagen',
  cinemaMore: 'Mehr zu diesen Filtern',
  cinemaEmpty: 'Zu diesen Filtern gibt es nichts mehr. Bitte Filter lockern.',
  menuContinue: 'Fortsetzen',
  menuNewEpisodes: 'Neue Folgen',
  menuWatching: 'Ich schaue',
  menuBookmarks: 'Lesezeichen',
  menuCollections: 'Sammlungen',
  menuHistory: 'Verlauf',
  menuMovies: 'Filme',
  menuSeries: 'Serien',
  menuConcerts: 'Konzerte',
  menu3D: '3D',
  menuDocs: 'Dokus',
  menuTvShows: 'TV-Shows',
  menuLiveTV: 'Live TV',
  menuSettings: 'Einstellungen',
  menuProfile: 'Profil',

  categoryMovies: 'Filme',
  categorySeries: 'Serien',
  categoryConcerts: 'Konzerte',
  category3D: '3D',
  categoryDocs: 'Dokumentationen',
  categoryTvShows: 'TV-Shows',
  categoryContinueWatching: 'Weiterschauen',

  popularMovies: 'Beliebte Filme',
  newMovies: 'Neue Filme',
  popularSeries: 'Beliebte Serien',
  newSeries: 'Neue Serien',
  newConcerts: 'Neue Konzerte',
  new3D: 'Neues 3D',
  newDocs: 'Neue Dokumentationen',
  newDocuseries: 'Neue Doku-Serien',
  newTvShows: 'Neue TV-Shows',

  searchPlaceholder: 'Suchen...',
  searchHint: 'Suchbegriff eingeben',
  searchNoResults: 'Keine Ergebnisse gefunden',
  searchResults: 'Suchergebnisse',

  play: 'Abspielen',
  startWatching: 'Ansehen starten',
  allWatched: 'Alles gesehen',
  seasons: 'Staffeln',
  season: 'Staffel',
  episode: 'Folge',
  episodes: 'Folgen',
  videoVersion: 'Fassung',
  videoVersions: 'Fassungen',
  previousEpisode: 'Vorherige',
  nextEpisode: 'Nächste',
  toggleWatchedHint: 'Grün — gesehen / ungesehen',
  markWatched: 'Als gesehen markieren',
  markUnwatched: 'Gesehen-Markierung entfernen',
  director: 'Regisseur',
  cast: 'Besetzung',
  country: 'Land',
  fullInfo: 'Vollständige Informationen',
  backToSummary: 'Zurück zur Übersicht',
  synopsis: 'Handlung',
  hourShort: 'Std.',
  minuteShort: 'Min.',
  typeMovie: 'Film',
  typeSeries: 'Serie',
  typeDocumentary: 'Dokumentarfilm',
  typeDocuseries: 'Dokuserie',
  typeTvShow: 'TV-Show',
  typeConcert: 'Konzert',
  type3D: '3D',

  settings: 'Einstellungen',
  clientSettings: 'Streaming',
  localSettings: 'Anwendung',
  support4k: '4K-Unterstützung',
  supportHevc: 'HEVC/H.265',
  supportHdr: 'HDR',
  supportSsl: 'SSL/HTTPS',
  mixedPlaylist: 'Gemischte Playlist',
  server: 'Server',
  streaming: 'Streaming',
  language: 'Sprache',
  on: 'An',
  off: 'Aus',
  notSelected: 'Nicht ausgewählt',
  saving: 'Speichern...',

  profile: 'Profil',
  subscription: 'Abonnement',
  subscriptionActive: 'Aktiv',
  subscriptionInactive: 'Inaktiv',
  expires: 'Läuft ab',
  daysLeft: 'Tage übrig',
  logout: 'Abmelden',

  authTitle: 'Anmelden',
  authInstructions: 'Zum Anmelden besuchen Sie:',
  authVisit: 'kino.watch/device',
  authEnterCode: 'Code eingeben:',
  authWaiting: 'Warte auf Autorisierung...',

  playbackFailed: 'Wiedergabe fehlgeschlagen. Versuche es erneut oder wähle eine andere Qualität.',
  errorLoading: 'Laden fehlgeschlagen',
  errorNoItems: 'Keine Einträge gefunden',
  retry: 'Erneut versuchen',
  noSeasonsAvailable: 'Keine Staffeln verfügbar',
  newEpisodesCount: 'neu',

  loadingMore: 'Mehr laden...',

  quality: 'Videoqualität',
  qualityAuto: 'Auto (Beste)',
  quality4k: '4K (2160p)',
  quality1080p: 'Full HD (1080p)',
  quality720p: 'HD (720p)',
  quality480p: 'SD (480p)',

  audio: 'Audio',
  subtitles: 'Untertitel',
  subtitlesOff: 'Aus',
  subtitlesFailed: 'Laden fehlgeschlagen',
  original: 'Original',

  player: 'Player',
  playerNative: 'Nativ (webOS)',
  playerBuiltin: 'Eingebaut',

  addToBookmarks: 'Zu Lesezeichen hinzufügen',
  removeFromBookmarks: 'Aus Lesezeichen entfernen',
  createFolder: 'Ordner erstellen',
  deleteFolder: 'Ordner löschen',
  newFolderName: 'Neuer Ordner',
  confirmDelete: 'Diesen Ordner löschen?',
  collectionsShuffle: 'Mischen',
  collectionsPageDown: 'Seite nach unten',
  collectionsJumpTop: 'Nach oben',
  collectionsSortAz: 'A–Z',
  bookmarkAdded: 'Zu Lesezeichen hinzugefügt',
  bookmarkRemoved: 'Aus Lesezeichen entfernt',

  similar: 'Ähnlich',
  similarSpirit: 'Ähnliche Stimmung',
  seeAll: 'Alle anzeigen',
  trailer: 'Trailer',

  addToWatchlist: 'Merkliste',
  removeFromWatchlist: 'Von Merkliste entfernen',

  genre: 'Genre',
  allGenres: 'Alle Genres',
  allCountries: 'Alle Länder',
  allTypes: 'Alle Typen',
  type: 'Typ',
  sort: 'Sortierung',
  sortNewest: 'Neueste',
  sortRating: 'Bewertung',
  sortViews: 'Aufrufe',
  sortYear: 'Jahr',
  sortTitle: 'Titel',
  year: 'Jahr',
  allYears: 'Alle Jahre',
  filter4k: 'Nur 4K',
  allQualities: 'Alle Qualitäten',
  filterKp: 'Kinopoisk',
  filterImdb: 'IMDb',
  ratingAny: 'Beliebig',
  ratingFrom6: 'ab 6',
  ratingFrom7: 'ab 7',
  ratingFrom8: 'ab 8',
  filterFinished: 'Status',
  finishedAny: 'Alle',
  finishedOnly: 'Abgeschlossen',
  searchField: 'Suchen in',
  searchFieldAny: 'Überall',
  searchFieldTitle: 'Titel',
  searchFieldActor: 'Schauspieler',
  searchFieldDirector: 'Regisseur',
  applyRecommendedSettings: 'Empfohlene Geräteeinstellungen anwenden',
  recommendedSettingsApplied: 'Empfohlene Einstellungen angewendet',

  showContinueWatching: '„Weiterschauen“ auf Startseite anzeigen',
  pinSideMenu: 'Seitenmenü ausgeklappt lassen',
  freshMovies: 'Frische Filme',
  freshSeries: 'Frische Serien',
  // area:home
  homeShelfCount: '{n} von {total}',
  homeTimeLeft: 'noch {time}',
  homeContinueHint: 'OK — fortsetzen, ↑ — Details',
  homeKinopoisk: 'Kinopoisk',
  homeLikes: 'gefällt es',

  // area:item
  itemMore: 'Mehr',
  itemResumeFrom: 'ab {time}',
  itemBookmark: 'Merken',
  itemWatched: 'gesehen',
  itemMinutesLeft: 'noch {n} Min.',
  itemNoFolders: 'Noch keine Ordner. Erstelle den ersten im Bereich „Lesezeichen“.',
  itemClose: 'Schließen',
  itemMorePeople: 'Weitere',

  // area:player
  subtitlesMain: 'Haupt',
  subtitlesAdditional: 'Zusätzlich',
  subtitlesRetry: 'OK: erneut versuchen',
  playerPlay: 'Abspielen',
  playerPause: 'Pause',
  playerQuality: 'Qualität',
  playerNextEpisode: 'Nächste Folge',
  playerBack: 'Zurück',
  playerErrorTitle: 'Video wird nicht abgespielt',
  playerErrorNetwork: 'Keine Verbindung zum Videoserver. Prüfe das Internet und versuche es erneut.',
  playerErrorFormat: 'Der Fernseher konnte dieses Video nicht abspielen. Versuche es erneut oder wähle eine andere Qualität.',
  playerErrorUnknown: 'Bei der Wiedergabe ist etwas schiefgelaufen. Versuche es erneut.',
  subtitlesTrack: 'Spur',
  subtitlesLook: 'Anpassen',
  subtitlesSample: 'So sehen die Untertitel aus',
  subtitlesSize: 'Größe',
  subtitlesSizeSmall: 'Klein',
  subtitlesSizeNormal: 'Normal',
  subtitlesSizeLarge: 'Groß',
  subtitlesSizeHuge: 'Sehr groß',
  subtitlesColor: 'Farbe',
  subtitlesColorWhite: 'Weiß',
  subtitlesColorYellow: 'Gelb',
  subtitlesColorGrey: 'Grau',
  subtitlesBackground: 'Hintergrund',
  subtitlesBackgroundNone: 'Keiner',
  subtitlesBackgroundNormal: 'Halbtransparent',
  subtitlesBackgroundSolid: 'Deckend',
  subtitlesPosition: 'Position',
  subtitlesPositionLow: 'Ganz unten',
  subtitlesPositionNormal: 'Unten',
  subtitlesPositionHigh: 'Höher',
  subtitlesPositionHigher: 'Noch höher',
  subtitlesShift: 'Versatz',
  subtitlesShiftMain: 'Versatz Haupt',
  subtitlesShiftAdditional: 'Versatz zusätzl.',
  subtitlesShiftNone: 'Kein Versatz',
  subtitlesLater: 's später',
  subtitlesEarlier: 's früher',
  trackAlways: 'Für alle Titel',
  defaultAudio: 'Standard-Tonspur',
  defaultAudioFirst: 'Erste verfügbare',
  defaultSubtitles: 'Standard-Untertitel',

  // area:catalog
  catalogFilters: 'Filter',
  catalogQuality: 'Qualität',
  catalogReset: 'Zurücksetzen',
  catalogResetFilters: 'Filter zurücksetzen',
  catalogEmpty: 'Nichts passt zu diesen Filtern',
  catalogTotal: 'Gesamt',
  catalogFound: 'Gefunden',
  catalogOpenMenu: 'Menü öffnen',
  catalogNoNewEpisodes: 'Keine neuen Folgen',
  catalogHistoryEmpty: 'Noch nichts angesehen',
  catalogHistoryDelete: 'Aus Verlauf löschen',
  catalogHistoryDone: 'Löschen beenden',
  catalogHistoryPick: 'OK auf einem Titel löscht ihn aus dem Verlauf',
  catalogHistoryConfirm: 'Aus Verlauf löschen?',
  catalogDelete: 'Löschen',
  catalogCancel: 'Abbrechen',
  catalogDeleteFailed: 'Löschen fehlgeschlagen. Bitte erneut versuchen.',
  catalogSearchPlaceholder: 'Titel, Schauspieler oder Regisseur',
  catalogRecent: 'Letzte Suchen',
  catalogRemove: 'Entfernen',
  catalogBestMatch: 'Beste Treffer',
  catalogMoreFailed: 'Weitere Titel nicht geladen. Zum Wiederholen nach unten drücken.',

  // area:sections
  sectionsCancel: 'Abbrechen',
  sectionsBackHint: 'Zurück öffnet das Menü',
  sectionsActionFailed: 'Das hat nicht geklappt. Bitte erneut versuchen.',
  cinemaTicket: 'Ticket',
  cinemaDrawing: 'Ticket wird gezogen...',
  cinemaLoosen: 'Filter lockern',
  collectionsBack: 'Zu den Sammlungen',
  bookmarksRemoveItem: 'Aus Ordner entfernen',
  bookmarksRemoveHint: 'Titel wählen und OK drücken. Zurück bricht ab.',
  bookmarksRemoveConfirm: 'Diesen Titel aus dem Ordner entfernen?',
  bookmarksEmptyFolder: 'Dieser Ordner ist leer',
  bookmarksBack: 'Zu den Ordnern',
  bookmarksNameHint: 'OK öffnet die Tastatur',
  bookmarksCreate: 'Erstellen',
  logoutConfirm: 'Abmelden?',
  logoutConfirmText: 'Für die erneute Anmeldung brauchen Sie einen neuen Code und ein Handy oder einen Computer.',
  authScan: 'Oder mit der Handykamera scannen',
  authExpired: 'Der Code ist abgelaufen',
  authFailed: 'Anmeldung fehlgeschlagen',
  authNewCode: 'Neuen Code anfordern',
}

const uk: Translations = {
  cinLate: 'Ліміт перевищено',
  cinSpare: 'У запасі',
  cinExit: 'Завершити раунд',
  cinLeave: 'Вийти й скинути голоси?',
  cinAgain: 'Новий раунд',
  cinRandom: 'Випадковий зі збігів',
  cinNone: 'Збігів поки немає',
  cinMatches: 'Збіги',
  cinReady: 'Почати',
  cinPass: 'Передайте пульт',
  cinSkip: 'Пропустити',
  cinYes: 'Хочу дивитися',
  cinViewer: 'Глядач',
  cinPair: 'Вибрати вдвох',
  cinGenreFirst: 'Пріоритет має вибраний вами жанр',
  cinNoTaste: 'Улюбленого жанру поки немає. Оцінюйте фільми в меню «Ще».',
  cinReason: 'За вашими оцінками',
  cinReset: 'Видалити всі оцінки?',
  cinRatings: 'Мої оцінки',
  cinTaste: 'На мій смак',
  cinRemove: 'Прибрати оцінку',
  cinDislike: 'Не сподобалось',
  cinLike: 'Сподобалось',
  cinLove: 'Люблю',
  cinRate: 'Оцінити фільм',
  cinUnlimited: 'Без обмежень',
  cinCheck: 'Перевірити ще',
  cinNoTime: 'У цій групі немає відповідних фільмів',
  cinOver: 'Запізно для обраного часу. Дивитися?',
  cinTomorrow: 'завтра',
  cinEnds: 'З початку · кінець о',
  cinUntil: 'Завершити до',
  cinTime: 'Час',
  cinOptions: 'Ще',
  cinPrev: 'Попередній',
  cinApply: 'Застосувати',
  cinReplace: 'Замінити на цей сеанс?',
  cinPast: 'Ностальгія',
  cinMystery: 'Розгадати таємницю',
  cinTense: 'Тримає в напрузі',
  cinLight: 'Легке',
  cinAny: 'Будь-який настрій',
  cinMood: 'Настрій',
  appName: 'KPuppy',
  loading: 'Завантаження...',
  loadingContent: 'Завантаження вмісту...',

  menuHome: 'Головна',
  menuSearch: 'Пошук',
  menuMyCinema: 'Мій кінозал',
  cinemaType: 'Що',
  cinemaOpen: 'Відкрити',
  cinemaDetails: 'Докладніше',
  cinemaNext: 'Інший квиток',
  cinemaSeen: 'Вже бачив',
  cinemaHide: 'Не пропонувати',
  cinemaUndo: 'Повернути',
  cinemaMarkedSeen: 'позначено як переглянуте',
  cinemaMarkedHidden: 'більше не запропоную',
  cinemaMore: 'Ще за цими умовами',
  cinemaEmpty: 'За цими умовами нічого не лишилося. Послабте фільтри.',
  menuContinue: 'Продовжити',
  menuNewEpisodes: 'Нові епізоди',
  menuWatching: 'Я дивлюся',
  menuBookmarks: 'Закладки',
  menuCollections: 'Добірки',
  menuHistory: 'Історія',
  menuMovies: 'Фільми',
  menuSeries: 'Серіали',
  menuConcerts: 'Концерти',
  menu3D: '3D',
  menuDocs: 'Документальні',
  menuTvShows: 'ТБ-шоу',
  menuLiveTV: 'Прямий ефір',
  menuSettings: 'Налаштування',
  menuProfile: 'Профіль',

  categoryMovies: 'Фільми',
  categorySeries: 'Серіали',
  categoryConcerts: 'Концерти',
  category3D: '3D',
  categoryDocs: 'Документальні',
  categoryTvShows: 'ТБ-шоу',
  categoryContinueWatching: 'Продовжити перегляд',

  popularMovies: 'Популярні фільми',
  newMovies: 'Нові фільми',
  popularSeries: 'Популярні серіали',
  newSeries: 'Нові серіали',
  newConcerts: 'Нові концерти',
  new3D: 'Нове 3D',
  newDocs: 'Нові документальні',
  newDocuseries: 'Нові докусеріали',
  newTvShows: 'Нові ТБ-шоу',

  searchPlaceholder: 'Пошук...',
  searchHint: 'Введіть запит',
  searchNoResults: 'Нічого не знайдено',
  searchResults: 'Результати пошуку',

  play: 'Дивитися',
  startWatching: 'Почати перегляд',
  allWatched: 'Усе переглянуто',
  seasons: 'Сезони',
  season: 'Сезон',
  episode: 'Серія',
  episodes: 'Серії',
  videoVersion: 'Версія',
  videoVersions: 'Версії',
  previousEpisode: 'Попередня',
  nextEpisode: 'Наступна',
  toggleWatchedHint: 'Зелена — позначити переглянутим',
  markWatched: 'Позначити перегляд',
  markUnwatched: 'Зняти позначку перегляду',
  director: 'Режисер',
  cast: 'У ролях',
  country: 'Країна',
  fullInfo: 'Повна інформація',
  backToSummary: 'До основного екрана',
  synopsis: 'Опис',
  hourShort: 'год',
  minuteShort: 'хв',
  typeMovie: 'Фільм',
  typeSeries: 'Серіал',
  typeDocumentary: 'Документальний фільм',
  typeDocuseries: 'Документальний серіал',
  typeTvShow: 'ТБ-шоу',
  typeConcert: 'Концерт',
  type3D: '3D',

  settings: 'Налаштування',
  clientSettings: 'Відтворення',
  localSettings: 'Застосунок',
  support4k: 'Підтримка 4K',
  supportHevc: 'HEVC/H.265',
  supportHdr: 'HDR',
  supportSsl: 'SSL/HTTPS',
  mixedPlaylist: 'Змішаний плейлист',
  server: 'Сервер',
  streaming: 'Тип потоку',
  language: 'Мова',
  on: 'Увімк',
  off: 'Вимк',
  notSelected: 'Не вибрано',
  saving: 'Збереження...',

  profile: 'Профіль',
  subscription: 'Підписка',
  subscriptionActive: 'Активна',
  subscriptionInactive: 'Неактивна',
  expires: 'Закінчується',
  daysLeft: 'днів залишилось',
  logout: 'Вийти',

  authTitle: 'Вхід',
  authInstructions: 'Для входу перейдіть на:',
  authVisit: 'kino.watch/device',
  authEnterCode: 'Введіть код:',
  authWaiting: 'Очікування авторизації...',

  playbackFailed: 'Не вдалося запустити відео. Спробуйте ще раз або виберіть іншу якість.',
  errorLoading: 'Помилка завантаження',
  errorNoItems: 'Нічого не знайдено',
  retry: 'Повторити',
  noSeasonsAvailable: 'Сезони недоступні',
  newEpisodesCount: 'нових',

  loadingMore: 'Завантаження...',

  quality: 'Якість відео',
  qualityAuto: 'Авто (найкраща)',
  quality4k: '4K (2160p)',
  quality1080p: 'Full HD (1080p)',
  quality720p: 'HD (720p)',
  quality480p: 'SD (480p)',

  audio: 'Озвучення',
  subtitles: 'Субтитри',
  subtitlesOff: 'Вимк',
  subtitlesFailed: 'не вдалося завантажити',
  original: 'Оригінал',

  player: 'Плеєр',
  playerNative: 'Нативний (webOS)',
  playerBuiltin: 'Вбудований',

  addToBookmarks: 'Додати до закладок',
  removeFromBookmarks: 'Видалити із закладок',
  createFolder: 'Створити теку',
  deleteFolder: 'Видалити теку',
  newFolderName: 'Нова тека',
  confirmDelete: 'Видалити цю теку?',
  collectionsShuffle: 'Перемішати',
  collectionsPageDown: 'Сторінка вниз',
  collectionsJumpTop: 'На початок',
  collectionsSortAz: 'А–Я',
  bookmarkAdded: 'Додано до закладок',
  bookmarkRemoved: 'Видалено із закладок',

  similar: 'Схоже',
  similarSpirit: 'Схоже за духом',
  seeAll: 'Дивитися все',
  trailer: 'Трейлер',

  addToWatchlist: 'Буду дивитися',
  removeFromWatchlist: 'Прибрати зі списку',

  genre: 'Жанр',
  allGenres: 'Усі жанри',
  allCountries: 'Усі країни',
  allTypes: 'Усі типи',
  type: 'Тип',
  sort: 'Сортування',
  sortNewest: 'Новинки',
  sortRating: 'Рейтинг',
  sortViews: 'Перегляди',
  sortYear: 'Рік',
  sortTitle: 'Назва',
  year: 'Рік',
  allYears: 'Усі роки',
  filter4k: 'Лише 4K',
  allQualities: 'Будь-яка якість',
  filterKp: 'Кінопошук',
  filterImdb: 'IMDb',
  ratingAny: 'Будь-який',
  ratingFrom6: 'від 6',
  ratingFrom7: 'від 7',
  ratingFrom8: 'від 8',
  filterFinished: 'Статус',
  finishedAny: 'Усі',
  finishedOnly: 'Завершені',
  searchField: 'Шукати в',
  searchFieldAny: 'Скрізь',
  searchFieldTitle: 'Назва',
  searchFieldActor: 'Актор',
  searchFieldDirector: 'Режисер',
  applyRecommendedSettings: 'Застосувати рекомендовані налаштування',
  recommendedSettingsApplied: 'Рекомендовані налаштування застосовано',

  showContinueWatching: 'Показувати «Продовжити перегляд» на головній',
  pinSideMenu: 'Не ховати бічну панель',
  freshMovies: 'Свіжі фільми',
  freshSeries: 'Свіжі серіали',
  // area:home
  homeShelfCount: '{n} з {total}',
  homeTimeLeft: 'залишилося {time}',
  homeContinueHint: 'OK — продовжити, ↑ — докладніше',
  homeKinopoisk: 'Кінопошук',
  homeLikes: 'подобається',

  // area:item
  itemMore: 'Докладніше',
  itemResumeFrom: 'з {time}',
  itemBookmark: 'До закладок',
  itemWatched: 'переглянуто',
  itemMinutesLeft: 'залишилося {n} хв',
  itemNoFolders: 'Тек поки немає. Створіть першу в розділі «Закладки».',
  itemClose: 'Закрити',
  itemMorePeople: 'Ще',

  // area:player
  subtitlesMain: 'Головні',
  subtitlesAdditional: 'Додаткові',
  subtitlesRetry: 'OK — ще раз',
  playerPlay: 'Дивитися',
  playerPause: 'Пауза',
  playerQuality: 'Якість',
  playerNextEpisode: 'Наступна серія',
  playerBack: 'Назад',
  playerErrorTitle: 'Відео не відтворюється',
  playerErrorNetwork: 'Немає зв’язку з відеосервером. Перевірте інтернет і спробуйте ще раз.',
  playerErrorFormat: 'Телевізор не зміг відтворити це відео. Спробуйте ще раз або виберіть іншу якість.',
  playerErrorUnknown: 'Під час відтворення щось пішло не так. Спробуйте ще раз.',
  subtitlesTrack: 'Доріжка',
  subtitlesLook: 'Налаштування',
  subtitlesSample: 'Такий вигляд матимуть субтитри',
  subtitlesSize: 'Розмір',
  subtitlesSizeSmall: 'Дрібний',
  subtitlesSizeNormal: 'Звичайний',
  subtitlesSizeLarge: 'Великий',
  subtitlesSizeHuge: 'Дуже великий',
  subtitlesColor: 'Колір',
  subtitlesColorWhite: 'Білий',
  subtitlesColorYellow: 'Жовтий',
  subtitlesColorGrey: 'Сірий',
  subtitlesBackground: 'Тло',
  subtitlesBackgroundNone: 'Без тла',
  subtitlesBackgroundNormal: 'Напівпрозоре',
  subtitlesBackgroundSolid: 'Щільне',
  subtitlesPosition: 'Розташування',
  subtitlesPositionLow: 'Біля краю',
  subtitlesPositionNormal: 'Внизу',
  subtitlesPositionHigh: 'Вище',
  subtitlesPositionHigher: 'Ще вище',
  subtitlesShift: 'Зсув',
  subtitlesShiftMain: 'Зсув головних',
  subtitlesShiftAdditional: 'Зсув дод.',
  subtitlesShiftNone: 'Без зсуву',
  subtitlesLater: 'с пізніше',
  subtitlesEarlier: 'с раніше',
  trackAlways: 'Вмикати всюди',
  defaultAudio: 'Озвучення за замовчуванням',
  defaultAudioFirst: 'Перше у списку',
  defaultSubtitles: 'Субтитри за замовчуванням',

  // area:catalog
  catalogFilters: 'Фільтри',
  catalogQuality: 'Якість',
  catalogReset: 'Скинути',
  catalogResetFilters: 'Скинути фільтри',
  catalogEmpty: 'За цими фільтрами нічого немає',
  catalogTotal: 'Усього',
  catalogFound: 'Знайдено',
  catalogOpenMenu: 'Відкрити меню',
  catalogNoNewEpisodes: 'Нових серій немає',
  catalogHistoryEmpty: 'Ви ще нічого не дивилися',
  catalogHistoryDelete: 'Видалити з історії',
  catalogHistoryDone: 'Завершити видалення',
  catalogHistoryPick: 'OK на картці видалить її з історії',
  catalogHistoryConfirm: 'Видалити з історії?',
  catalogDelete: 'Видалити',
  catalogCancel: 'Скасувати',
  catalogDeleteFailed: 'Не вдалося видалити. Спробуйте ще раз.',
  catalogSearchPlaceholder: 'Назва, актор або режисер',
  catalogRecent: 'Нещодавні запити',
  catalogRemove: 'Прибрати',
  catalogBestMatch: 'За збігом',
  catalogMoreFailed: 'Не вдалося завантажити далі. Натисніть вниз, щоб повторити.',

  // area:sections
  sectionsCancel: 'Скасувати',
  sectionsBackHint: 'Назад — відкрити меню',
  sectionsActionFailed: 'Не вийшло. Спробуйте ще раз.',
  cinemaTicket: 'Квиток',
  cinemaDrawing: 'Обираємо квиток...',
  cinemaLoosen: 'Послабити фільтри',
  collectionsBack: 'До добірок',
  bookmarksRemoveItem: 'Прибрати з папки',
  bookmarksRemoveHint: 'Оберіть, що прибрати, і натисніть OK. Назад — скасувати.',
  bookmarksRemoveConfirm: 'Прибрати це з папки?',
  bookmarksEmptyFolder: 'У цій папці поки порожньо',
  bookmarksBack: 'До папок',
  bookmarksNameHint: 'OK — відкрити клавіатуру',
  bookmarksCreate: 'Створити',
  logoutConfirm: 'Вийти з акаунта?',
  logoutConfirmText: 'Щоб увійти знову, знадобляться новий код і телефон або комп’ютер.',
  authScan: 'Або наведіть камеру телефона',
  authExpired: 'Термін дії коду минув',
  authFailed: 'Не вдалося увійти',
  authNewCode: 'Отримати новий код',
}

export const translations: Record<Language, Translations> = { en, ru, uk, de }

export function getTranslations(lang: Language): Translations {
  return translations[lang] || translations.en
}
