"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

type Photos = {
  faceByName: Record<string, string>;
  cardById: Record<string, string>;
  faceById: Record<string, string>;
};
const none: Photos = { faceByName: {}, cardById: {}, faceById: {} };
const PhotosContext = createContext<Photos>(none);

// Makes a group's photos available to every avatar inside. Outside of it, or
// for members without a photo, avatars show coloured initials.
export default function MemberPhotos({
  groupId,
  members,
  photoIds,
  children,
}: {
  groupId: string;
  members: { id: string; display_name: string }[];
  photoIds: string[];
  children: ReactNode;
}) {
  const photos = useMemo(() => {
    if (photoIds.length === 0) return none;
    const url = (id: string, size: string) => `/groups/${groupId}/photos/${id}?size=${size}`;
    const result: Photos = { faceByName: {}, cardById: {}, faceById: {} };
    for (const m of members) {
      if (!photoIds.includes(m.id)) continue;
      result.faceById[m.id] = url(m.id, "face");
      result.cardById[m.id] = url(m.id, "card");
      // Avatars only know the name: skip it when two members share it
      if (members.filter((x) => x.display_name === m.display_name).length === 1)
        result.faceByName[m.display_name] = url(m.id, "face");
    }
    return result;
  }, [groupId, members, photoIds]);
  return <PhotosContext.Provider value={photos}>{children}</PhotosContext.Provider>;
}

export const useMemberPhotos = () => useContext(PhotosContext);
