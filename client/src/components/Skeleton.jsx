// Grey placeholder shapes with a moving shine while data loads
export const Skeleton = ({ h = 16, w = '100%', r }) => <div className="skel" aria-hidden="true" style={{ height: h, width: w, ...(r && { borderRadius: r }) }} />;
export const CardSkeleton = () => <div className="card" role="presentation" style={{ display: 'grid', gap: 10 }}><Skeleton h={18} w="40%" /><Skeleton h={22} w="75%" /><Skeleton w="55%" /><Skeleton h={8} /><Skeleton h={40} r={8} /></div>;
export const GridSkeleton = ({ n = 3 }) => <div className="grid" role="status" aria-label="Loading events">{Array.from({ length: n }, (_, i) => <CardSkeleton key={i} />)}</div>;
