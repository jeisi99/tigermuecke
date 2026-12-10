import React from 'react';
import { useTranslation } from './i18n';

// Bestimmungshilfe: Fotohilfe 1 (Eier) und Fotohilfe 2 (adulte Mücken).
// Die Bilder liegen in public/hilfe/.
const arten = [
    {
        name: 'Aedes albopictus',
        titelKey: 'artAlbopictus',
        merkmale: ['albo1', 'albo2', 'albo3', 'albo4'],
    },
    {
        name: 'Aedes koreicus',
        titelKey: 'artKoreicus',
        merkmale: ['kor1', 'kor2', 'kor3'],
    },
    {
        name: 'Aedes japonicus',
        titelKey: 'artJaponicus',
        merkmale: ['jap1', 'jap2', 'jap3', 'jap4'],
    },
];

export default function Hilfe() {
    const { t } = useTranslation();
    return (
        <div className="hilfe">
            <h2>{t('hilfe')}</h2>

            <h3>{t('hilfeEierTitel')}</h3>
            <img src="hilfe/eier.png" alt={t('hilfeEierAlt')} />
            <p>{t('hilfeEierText')}</p>

            <h3>{t('hilfeMueckenTitel')}</h3>
            <img src="hilfe/muecken.jpg" alt={t('hilfeMueckenAlt')} />
            <div className="hilfe-arten">
                {arten.map((art) => (
                    <section key={art.name}>
                        <h4>
                            <em>{art.name}</em>
                            <br />
                            {t(art.titelKey)}
                        </h4>
                        <ul>
                            {art.merkmale.map((key) => (
                                <li key={key}>{t(key)}</li>
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
        </div>
    );
}
