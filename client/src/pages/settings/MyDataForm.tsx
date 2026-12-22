import { useQuery } from '@tanstack/react-query';
import { Download, PackageCheck } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '../../api/client';
import { ownFiles, packMyData, type ExportProgress } from '../../api/myData';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, Switch } from '../../components';
import { fileName, saveFile } from '../../export/save';
import { useToast } from '../../hooks/useToast';
import { countLabel, todayISO } from '../../lib/dates';

const megabytes = (size: number) => `${(size / 1024 / 1024).toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} MB`;

/** Stažení všeho, co v aplikaci uživateli patří. */
export function MyDataForm() {
  const user = useCurrentUser();
  const toast = useToast();
  const files = useQuery({ queryKey: ['files', 'own-size', user.id], queryFn: () => ownFiles(user.id) }).data;
  const [withFiles, setWithFiles] = useState(true);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [pack, setPack] = useState<{ blob: Blob; missing: number } | null>(null);

  const prepare = async () => {
    setPack(null);
    setProgress({ done: 0, total: 0 });
    try {
      setPack(await packMyData(user.id, withFiles, setProgress));
    } catch (err) {
      toast(errorMessage(err, 'Data se nepodařilo připravit.'), 'error');
    } finally {
      setProgress(null);
    }
  };
  return (
    <div className="nd-form">
      <p>
        Balíček obsahuje tvoje osobní záznamy, společné záznamy domácnosti a tvoje zprávy z chatu. Osobní data ostatních členů v něm nejsou.
      </p>
      <Switch
        label="Přiložit moje fotky a dokumenty"
        text={files ? (files.count ? `${countLabel(files.count, 'soubor', 'soubory', 'souborů')}, ${megabytes(files.size)}` : 'Zatím žádné nemáš') : 'Zjišťuji velikost…'}
        checked={withFiles}
        disabled={progress !== null}
        onChange={(on) => {
          setWithFiles(on);
          setPack(null);
        }}
      />
      {pack ? (
        <>
          <Button variant="primary" icon={<Download size={16} />} onClick={() => void saveFile(pack.blob, fileName(`Nas domov moje data ${todayISO()}`, 'zip'))}>
            Uložit balíček ({megabytes(pack.blob.size)})
          </Button>
          <p className="nd-muted nd-small">
            <PackageCheck size={14} aria-hidden /> Hotovo. Uvnitř je přehledný sešit pro Excel, úplná data a složka se soubory.
            {pack.missing > 0 && ` ${countLabel(pack.missing, 'soubor', 'soubory', 'souborů')} se nepodařilo stáhnout.`}
          </p>
        </>
      ) : (
        <Button variant="primary" loading={progress !== null} icon={<Download size={16} />} onClick={() => void prepare()}>
          {progress ? (progress.total ? `Stahuji soubor ${progress.done + 1} z ${progress.total}` : 'Připravuji data') : 'Připravit moje data'}
        </Button>
      )}
    </div>
  );
}
