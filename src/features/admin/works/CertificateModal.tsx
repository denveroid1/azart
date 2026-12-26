import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Lang, Work } from '@/shared/core/types.ts';
import { CATS, T, catName, type Texts } from '@/shared/i18n/i18n.ts';
import Modal from '@/shared/ui/Modal.tsx';
import {
  buildCertificateData,
  defaultCertYear,
  todayIsoDate,
} from '@/features/admin/works/certificate.ts';

export interface CertificateModalProps {
  work: Work | null;
  allWorks: Work[];
  uiLang: Lang;
  t: Texts;
  onClose: () => void;
}

export default function CertificateModal({
  work,
  allWorks,
  uiLang,
  t,
  onClose,
}: CertificateModalProps) {
  const [certLang, setCertLang] = useState<Lang>(uiLang);
  const [collector, setCollector] = useState('');
  const [medium, setMedium] = useState('');
  const [year, setYear] = useState('');
  const [issueDate, setIssueDate] = useState('');

  useEffect(() => {
    if (!work) return;
    setCertLang(uiLang);
    setCollector('');
    setMedium('');
    setYear(defaultCertYear(work));
    setIssueDate(todayIsoDate());
  }, [work, uiLang]);

  useEffect(() => {
    if (!work) return;
    document.body.classList.add('coa-print-open');
    return () => {
      document.body.classList.remove('coa-print-open');
    };
  }, [work]);

  const ct = T[certLang];

  const data = useMemo(() => {
    if (!work) return null;
    return buildCertificateData({
      work,
      allWorks,
      certLang,
      unitLabel: ct.unitCm,
      collector,
      medium,
      year,
      issueDate,
    });
  }, [work, allWorks, certLang, ct.unitCm, collector, medium, year, issueDate]);

  if (!work || !data) return null;

  const categoryLabel = catName(CATS.find((c) => c.id === work.category) || CATS[0], certLang);
  const hasMedium = Boolean(data.mediumText);
  const hasYear = Boolean(data.yearText);

  const sheetNode = (
    <article className="coaSheet" aria-label={ct.coaHeading}>
      <div className="coaInnerFrame">
        <div className="coaSheetHead">
          <div className="coaBrand">
            <span className="coaBrandAz">AZ</span>
            <span className="coaBrandArt">art</span>
          </div>
          <div className="coaHeading">{ct.coaHeading}</div>
          <div className="coaSubheading">{ct.coaSubheading}</div>
          <div className="coaRule" aria-hidden="true" />
        </div>

        {data.imageUrl && (
          <div className="coaArtWrap">
            <img className="coaArtImg" src={data.imageUrl} alt={data.titlePrimary} />
          </div>
        )}

        <div className="coaTitleBlock">
          <h3 className="coaWorkTitle">{data.titlePrimary}</h3>
          {data.titleSecondary && <p className="coaWorkTitleAlt">{data.titleSecondary}</p>}
        </div>

        <dl className="coaMetaGrid">
          <div>
            <dt>{ct.coaArtistLabel}</dt>
            <dd>{ct.coaArtistName}</dd>
          </div>
          <div>
            <dt>{ct.coaNumberLabel}</dt>
            <dd className="coaMono">{data.idCode}</dd>
          </div>
          <div className={data.dimsText ? undefined : 'coaMetaWide'}>
            <dt>{ct.coaCategoryLabel}</dt>
            <dd>{categoryLabel}</dd>
          </div>
          {data.dimsText && (
            <div>
              <dt>{ct.coaDimsLabel}</dt>
              <dd>{data.dimsText}</dd>
            </div>
          )}
          {hasYear && (
            <div className={hasMedium ? undefined : 'coaMetaWide'}>
              <dt>{ct.coaYearLabel}</dt>
              <dd>{data.yearText}</dd>
            </div>
          )}
          {hasMedium && (
            <div className={hasYear ? undefined : 'coaMetaWide'}>
              <dt>{ct.coaMediumLabel}</dt>
              <dd>{data.mediumText}</dd>
            </div>
          )}
          {data.collectorText && (
            <div className="coaMetaWide">
              <dt>{ct.coaIssuedToLabel}</dt>
              <dd>{data.collectorText}</dd>
            </div>
          )}
          <div className="coaMetaWide">
            <dt>{ct.coaLinkLabel}</dt>
            <dd className="coaUrl">{data.url}</dd>
          </div>
        </dl>

        <p className="coaStatement">{ct.coaStatement}</p>

        <div className="coaSignRow">
          <div className="coaSignCol">
            <div className="coaSignLine" />
            <span>{ct.coaSignatureLabel}</span>
          </div>
          <div className="coaSignCol">
            <div className="coaSignLine">
              <span className="coaSignDateVal">{data.dateText}</span>
            </div>
            <span>{ct.coaDateLabel}</span>
          </div>
        </div>
      </div>
    </article>
  );

  return (
    <>
      <Modal
        open
        label={t.coaTitle}
        className="coaModal"
        boxClassName="coaModalBox"
        onOverlayClick={onClose}
        onEscape={onClose}
      >
        <div className="coaHead coaNoPrint">
          <div>
            <h2>{t.coaTitle}</h2>
            <p className="orderNote">{t.coaHint}</p>
          </div>
          <button type="button" className="closeBtn" aria-label={t.closeWindow} onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="coaControls coaNoPrint">
          <div className="coaLangRow">
            <span>{t.coaLangLabel}</span>
            <div className="coaLangPills" role="group" aria-label={t.coaLangLabel}>
              {(['en', 'ru'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  className={certLang === code ? 'active' : ''}
                  onClick={() => setCertLang(code)}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="coaFields">
            <label>
              {t.coaCollectorLabel}
              <input
                value={collector}
                onChange={(e) => setCollector(e.target.value)}
                placeholder={t.coaCollectorPh}
              />
            </label>
            <label>
              {t.coaMediumLabel}
              <input
                value={medium}
                onChange={(e) => setMedium(e.target.value)}
                placeholder={t.coaMediumPh}
              />
            </label>
            <label>
              {t.coaYearLabel}
              <input
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2026"
                inputMode="numeric"
              />
            </label>
            <label>
              {t.coaDateLabel}
              <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </label>
          </div>
        </div>

        <div className="coaPreviewWrap">{sheetNode}</div>

        <div className="coaFooter coaNoPrint">
          <button type="button" className="workFormSaveBtn" onClick={() => window.print()}>
            {t.coaPrintBtn}
          </button>
          <button type="button" className="workFormCancelBtn" onClick={onClose}>
            {t.closeWindow}
          </button>
        </div>
      </Modal>
      {typeof document !== 'undefined' &&
        createPortal(<div className="coaPrintPortal">{sheetNode}</div>, document.body)}
    </>
  );
}
