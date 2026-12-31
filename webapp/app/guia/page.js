import Guia from "../../components/Guia";
export const metadata = { title: "Cómo se usa Kora", description: "Crea un pase, mándalo por WhatsApp y ponla en tu celular." };
// Android avisa muy pronto que se puede instalar: se guarda para usarlo al tocar el boton.
const AVISO = "addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.koraInstala=e;dispatchEvent(new Event('kora-instala'))})";
export default function Pagina() { return <><script dangerouslySetInnerHTML={{ __html: AVISO }} /><Guia /></>; }
