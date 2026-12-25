export type Lang = 'en' | 'id'
export type Page = 'home' | 'join' | 'host' | 'modes' | 'downloads' | 'matches' | 'rankings' | 'competitions' | 'news' | 'player' | 'match' | 'login' | 'admin' | 'staff' | 'account' | 'clubs' | 'divisions' | 'co-op' | 'team-play'

export const repo = 'https://github.com/FirdausNova/pes2018-revived'
export const milestones = repo + '/blob/main/docs/MILESTONES.md'
export const communityPortalUrl: string = ''
export const verifiedOn = '2026-12-18'
export const paths: Record<Page, string> = {
  home: '', join: 'play/', host: 'play/host/', modes: 'modes/', downloads: 'downloads/',
  matches: 'matches/', rankings: 'rankings/', competitions: 'online-tournaments/', news: 'news/', player: 'players/', match: 'match/', login: 'login/', admin: 'admin/', staff: 'admin/login/', account:'account/', clubs:'clubs/', divisions:'online-divisions/', 'co-op':'clans/', 'team-play':'team-play/'
}
export const url = (lang: Lang, page: Page) => (lang === 'en' ? '/' : '/id/') + paths[page]
export const translator = (lang: Lang) => (en: string, id: string) => lang === 'en' ? en : id

export const modes = [
  {id:'friendly-match-lobby', name:'Friendly Match Lobby'}, {id:'quick-match', name:'Quick Match'},
  {id:'online-divisions', name:'Online Divisions'}, {id:'online-competition', name:'Online Competition'},
  {id:'pes-league', name:'PES LEAGUE'}, {id:'online-co-op', name:'Online Co-op'},
  {id:'team-play-lobby', name:'Team Play Lobby'}
]
