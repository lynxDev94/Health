import type { Metadata } from "next";

import {
  EmptyState,
  LifeColumn,
  LifeSubHeader,
  ListTitle,
} from "@/components/life/life-screen";
import { TagRow } from "@/components/life/tag-row";
import { requireAppUser } from "@/lib/auth/session";
import {
  getLifeTags,
  getNoteTagIds,
  getOpenLifeTasks,
} from "@/lib/life/queries";

export const metadata: Metadata = { title: "Tags · Life" };

/** Tags: rename or delete; new ones are made from a task's or note's details. */
export default async function TagsPage() {
  const user = await requireAppUser();
  const [tags, tasks, noteTagIds] = await Promise.all([
    getLifeTags(user.id),
    getOpenLifeTasks(user.id),
    getNoteTagIds(user.id),
  ]);
  const uses = new Map<string, number>();
  for (const tagId of [...tasks.flatMap((task) => task.tagIds), ...noteTagIds])
    uses.set(tagId, (uses.get(tagId) ?? 0) + 1);

  return (
    <>
      <LifeSubHeader backHref="/life/lists" backLabel="Lists" />
      <LifeColumn>
        <ListTitle
          title="Tags"
          count={tags.length}
          subtitle="Where or how you do things: @phone, @computer, @errands. Add new ones in a task's details."
        />
        {tags.length === 0 ? (
          <EmptyState>No tags yet.</EmptyState>
        ) : (
          <ul className="flex flex-col">
            {tags.map((tag) => (
              <TagRow key={tag.id} tag={tag} uses={uses.get(tag.id) ?? 0} />
            ))}
          </ul>
        )}
      </LifeColumn>
    </>
  );
}
