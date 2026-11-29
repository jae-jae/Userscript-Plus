import { builtinSources } from '@usp/sources'

export const ALLOWED_CONNECT_HOSTS: ReadonlySet<string> = new Set(
  builtinSources.flatMap((source) => source.connectHosts),
)
