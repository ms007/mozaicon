// A plain Omit on a union keeps only the fields that all its members share.
export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
