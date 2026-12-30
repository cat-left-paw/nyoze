import type { FrontmatterFields } from '../../editor-core/io/frontmatter'
import { DocumentInfoText } from './DocumentInfoText'

type FrontmatterViewProps = {
  fields: FrontmatterFields
  visible: boolean
  showTitle: boolean
  showAuthors: boolean
  showTranslators: boolean
  showRoleLabels: boolean
  authorLabel: string
  coAuthorLabel: string
  translatorLabel: string
  coTranslatorLabel: string
}

function PersonLine({
  label,
  name,
  showRoleLabels,
}: {
  label: string
  name: string
  showRoleLabels: boolean
}) {
  return (
    <p className='frontmatter-person'>
      <span className='frontmatter-person-label'>
        {showRoleLabels ? label : '\u00A0'}
      </span>
      <span className='frontmatter-person-name'><DocumentInfoText text={name} /></span>
    </p>
  )
}

function PersonListLines({
  label,
  names,
  showRoleLabels,
}: {
  label: string
  names: string[]
  showRoleLabels: boolean
}) {
  if (names.length === 0) return null
  return (
    <>
      {names.map((name, i) => (
        <p key={i} className='frontmatter-person'>
          {i === 0 && (
            <span className='frontmatter-person-label'>
              {showRoleLabels ? label : '\u00A0'}
            </span>
          )}
          {i > 0 && <span className='frontmatter-person-label' aria-hidden='true'>{'\u00A0'}</span>}
          <span className='frontmatter-person-name'><DocumentInfoText text={name} /></span>
        </p>
      ))}
    </>
  )
}

export function FrontmatterView({
  fields,
  visible,
  showTitle,
  showAuthors,
  showTranslators,
  showRoleLabels,
  authorLabel,
  coAuthorLabel,
  translatorLabel,
  coTranslatorLabel,
}: FrontmatterViewProps) {
  if (!visible) return null
  const hasTitle = showTitle && !!(fields.title || fields.original_title || fields.subtitle)
  const hasCredits = !!(
    (showAuthors &&
      (fields.author || (fields.co_authors && fields.co_authors.length > 0))) ||
    (showTranslators &&
      (fields.translator ||
        (fields.co_translators && fields.co_translators.length > 0)))
  )

  if (!hasTitle && !hasCredits) return null

  return (
    <div className='frontmatter-view'>
      {hasTitle && (
        <div className='frontmatter-top'>
          {fields.title && (
            <h1 className='frontmatter-title'><DocumentInfoText text={fields.title} /></h1>
          )}
          {fields.original_title && (
            <p className='frontmatter-original-title'><DocumentInfoText text={fields.original_title} /></p>
          )}
          {fields.subtitle && (
            <p className='frontmatter-subtitle'><DocumentInfoText text={fields.subtitle} /></p>
          )}
        </div>
      )}
      {hasCredits && (
        <div className='frontmatter-bottom'>
          {showAuthors && fields.author && (
            <PersonLine label={authorLabel} name={fields.author} showRoleLabels={showRoleLabels} />
          )}
          {showAuthors && fields.co_authors && fields.co_authors.length > 0 && (
            <PersonListLines
              label={coAuthorLabel}
              names={fields.co_authors}
              showRoleLabels={showRoleLabels}
            />
          )}
          {showTranslators && fields.translator && (
            <PersonLine label={translatorLabel} name={fields.translator} showRoleLabels={showRoleLabels} />
          )}
          {showTranslators && fields.co_translators && fields.co_translators.length > 0 && (
            <PersonListLines
              label={coTranslatorLabel}
              names={fields.co_translators}
              showRoleLabels={showRoleLabels}
            />
          )}
        </div>
      )}
    </div>
  )
}
