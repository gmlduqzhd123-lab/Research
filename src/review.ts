import { getProfile, isProfileId, type ProfileId } from './competition';
import type { DataTable, Kind, Project, Section } from './research';

/**
 * Peer review by file: the teacher sends a review request holding only the document text, a colleague
 * opens it in this app and writes comments per section, and the teacher loads the comment file back.
 * Nothing goes through a server.
 */
export const reviewRequestKind = 'research-studio-review-request';
export const reviewReplyKind = 'research-studio-review';
export const reviewLimit = 20;
export const commentLimit = 2000;

export type ReviewSection = { id: string; title: string; paragraphs: string[]; table?: DataTable };
export type ReviewRequest = {
  kind: typeof reviewRequestKind;
  version: 1;
  id: string;
  profileId: ProfileId;
  title: string;
  createdAt: string;
  labels: Record<Kind, string>;
  documents: Record<Kind, ReviewSection[]>;
};
export type ReviewComment = { kind: Kind; sectionId: string; text: string; resolved?: boolean };
export type ReviewReply = {
  kind: typeof reviewReplyKind;
  version: 1;
  requestId: string;
  profileId: ProfileId;
  reviewer: string;
  createdAt: string;
  comments: ReviewComment[];
};
/** A colleague's comments as kept in the project. */
export type PeerReview = {
  id: string;
  requestId: string;
  reviewer: string;
  createdAt: string;
  receivedAt: string;
  comments: ReviewComment[];
};

const plain = ({ id, title, paragraphs, table }: Section): ReviewSection => ({ id, title, paragraphs, ...(table ? { table } : {}) });

export function makeReviewRequest(
  project: Project,
  labels: Record<Kind, string>,
  title: string,
  id: string,
  createdAt = new Date().toISOString(),
): ReviewRequest {
  if (!project.draft) throw new Error('초안을 만든 뒤 검토를 요청할 수 있습니다.');
  return {
    kind: reviewRequestKind,
    version: 1,
    id,
    profileId: project.profileId,
    title,
    createdAt,
    labels,
    documents: { plan: project.draft.plan.map(plain), report: project.draft.report.map(plain) },
  };
}

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const text = (value: unknown, max = 4000): value is string => typeof value === 'string' && value.length <= max;
const isKind = (value: unknown): value is Kind => value === 'plan' || value === 'report';

function isTable(value: unknown) {
  const cells = (row: unknown) => Array.isArray(row) && row.length === 4 && row.every(cell => text(cell));
  return (
    record(value) &&
    text(value.title) &&
    cells(value.headers) &&
    Array.isArray(value.rows) &&
    value.rows.length <= 40 &&
    value.rows.every(cells)
  );
}

function isComment(value: unknown) {
  return (
    record(value) &&
    isKind(value.kind) &&
    text(value.sectionId, 40) &&
    text(value.text, commentLimit) &&
    (value.resolved === undefined || typeof value.resolved === 'boolean')
  );
}

export function isPeerReview(value: unknown) {
  return (
    record(value) &&
    text(value.id, 80) &&
    text(value.requestId, 80) &&
    text(value.reviewer, 40) &&
    text(value.createdAt, 40) &&
    text(value.receivedAt, 40) &&
    Array.isArray(value.comments) &&
    value.comments.length <= 100 &&
    value.comments.every(isComment)
  );
}

/** Reads a review request or a comment file; null when the text is neither (for example a project backup). */
export function parseReviewFile(
  source: string,
): { type: 'request'; request: ReviewRequest } | { type: 'reply'; reply: ReviewReply } | null {
  const value: unknown = JSON.parse(source);
  if (!record(value) || (value.kind !== reviewRequestKind && value.kind !== reviewReplyKind)) return null;
  if (value.version !== 1 || !isProfileId(value.profileId)) throw new Error('이 앱에서 만든 검토 파일인지 확인해 주세요.');
  if (value.kind === reviewRequestKind) {
    const documents = value.documents;
    const sections = (list: unknown) =>
      Array.isArray(list) &&
      list.length <= 12 &&
      list.every(
        section =>
          record(section) &&
          text(section.id, 40) &&
          text(section.title, 200) &&
          Array.isArray(section.paragraphs) &&
          section.paragraphs.length <= 50 &&
          section.paragraphs.every(item => text(item)) &&
          (section.table === undefined || isTable(section.table)),
      );
    if (
      !text(value.id, 80) ||
      !text(value.title, 300) ||
      !text(value.createdAt, 40) ||
      !record(value.labels) ||
      !text(value.labels.plan, 40) ||
      !text(value.labels.report, 40) ||
      !record(documents) ||
      !sections(documents.plan) ||
      !sections(documents.report)
    )
      throw new Error('검토 요청 파일의 형식을 확인해 주세요.');
    return { type: 'request', request: value as unknown as ReviewRequest };
  }
  if (
    !text(value.requestId, 80) ||
    !text(value.reviewer, 40) ||
    !text(value.createdAt, 40) ||
    !Array.isArray(value.comments) ||
    value.comments.length > 100 ||
    !value.comments.every(isComment)
  ) {
    throw new Error('검토 의견 파일의 형식을 확인해 주세요.');
  }
  return { type: 'reply', reply: value as unknown as ReviewReply };
}

export function makeReviewReply(
  request: ReviewRequest,
  reviewer: string,
  comments: ReviewComment[],
  createdAt = new Date().toISOString(),
): ReviewReply {
  return {
    kind: reviewReplyKind,
    version: 1,
    requestId: request.id,
    profileId: request.profileId,
    reviewer: reviewer.trim().slice(0, 40),
    createdAt,
    comments: comments
      .map(item => ({ kind: item.kind, sectionId: item.sectionId, text: item.text.trim().slice(0, commentLimit) }))
      .filter(item => item.text),
  };
}

/** Adds a colleague's comments to the project; the same file loaded twice is added once. */
export function addReview(
  project: Project,
  reply: ReviewReply,
  id: string,
  receivedAt = new Date().toISOString(),
): { project: Project; added: boolean } {
  if (reply.profileId !== project.profileId)
    throw new Error(`이 의견 파일은 ${getProfile(reply.profileId).title} 프로젝트의 검토 의견입니다. 해당 대회에서 불러오세요.`);
  const reviews = project.reviews ?? [];
  if (reviews.some(item => item.requestId === reply.requestId && item.reviewer === reply.reviewer && item.createdAt === reply.createdAt))
    return { project, added: false };
  const review: PeerReview = {
    id,
    requestId: reply.requestId,
    reviewer: reply.reviewer,
    createdAt: reply.createdAt,
    receivedAt,
    comments: reply.comments.map(item => ({ ...item, resolved: false })),
  };
  return { project: { ...project, reviews: [review, ...reviews].slice(0, reviewLimit) }, added: true };
}

/** Comments on one section from every review, newest review first. */
export function sectionComments(project: Pick<Project, 'reviews'>, kind: Kind, sectionId: string) {
  return (project.reviews ?? []).flatMap(review =>
    review.comments
      .map((comment, index) => ({ ...comment, index, reviewId: review.id, reviewer: review.reviewer || '동료' }))
      .filter(comment => comment.kind === kind && comment.sectionId === sectionId),
  );
}

export const openComments = (project: Pick<Project, 'reviews'>) =>
  (project.reviews ?? []).reduce((sum, review) => sum + review.comments.filter(item => !item.resolved).length, 0);

export function setCommentResolved(project: Project, reviewId: string, index: number, resolved: boolean): Project {
  return {
    ...project,
    reviews: (project.reviews ?? []).map(review =>
      review.id === reviewId
        ? { ...review, comments: review.comments.map((item, i) => (i === index ? { ...item, resolved } : item)) }
        : review,
    ),
  };
}
