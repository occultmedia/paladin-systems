"""
Terminal spider fleet: one BaseSpider subclass per agency site.

To add an agency: copy kw_aruba.py, change the class attributes and the
selectors, and add the class to SPIDERS below. Nothing else changes.
"""

from .all_property_aruba import AllPropertyArubaSpider
from .altovista_aruba import AltoVistaArubaSpider
from .agency_aruba import AgencyArubaSpider
from .aj_aruba import AjArubaSpider
from .ben_aruba import BenArubaSpider
from .bhhs_aruba import BhhsArubaSpider
from .bold_aruba import BoldArubaSpider
from .ccre_aruba import CcreArubaSpider
from .coldwell_banker_aruba import ColdwellBankerArubaSpider
from .base import BaseSpider, SiteBlockedError, SpiderStats
from .ev_aruba import EvArubaSpider
from .hkg_aruba import HkgArubaSpider
from .jz_aruba import JzArubaSpider
from .noba_aruba import NobaArubaSpider
from .idrealty_aruba import IdRealtyArubaSpider
from .kw_aruba import KWArubaSpider
from .mpg_aruba import MpgArubaSpider
from .remax_aruba import RemaxArubaSpider
from .weichert_aruba import WeichertArubaSpider

SPIDERS: dict[str, type[BaseSpider]] = {
    KWArubaSpider.agency_id: KWArubaSpider,
    AllPropertyArubaSpider.agency_id: AllPropertyArubaSpider,
    RemaxArubaSpider.agency_id: RemaxArubaSpider,
    BoldArubaSpider.agency_id: BoldArubaSpider,
    WeichertArubaSpider.agency_id: WeichertArubaSpider,
    ColdwellBankerArubaSpider.agency_id: ColdwellBankerArubaSpider,
    MpgArubaSpider.agency_id: MpgArubaSpider,
    BhhsArubaSpider.agency_id: BhhsArubaSpider,
    CcreArubaSpider.agency_id: CcreArubaSpider,
    AltoVistaArubaSpider.agency_id: AltoVistaArubaSpider,
    IdRealtyArubaSpider.agency_id: IdRealtyArubaSpider,
    HkgArubaSpider.agency_id: HkgArubaSpider,
    BenArubaSpider.agency_id: BenArubaSpider,
    AgencyArubaSpider.agency_id: AgencyArubaSpider,
    JzArubaSpider.agency_id: JzArubaSpider,
    NobaArubaSpider.agency_id: NobaArubaSpider,
    EvArubaSpider.agency_id: EvArubaSpider,
    AjArubaSpider.agency_id: AjArubaSpider,
}

__all__ = ["SPIDERS", "AgencyArubaSpider", "AjArubaSpider", "AllPropertyArubaSpider", "AltoVistaArubaSpider", "BhhsArubaSpider", "BoldArubaSpider", "BaseSpider", "BenArubaSpider", "CcreArubaSpider", "EvArubaSpider", "HkgArubaSpider", "IdRealtyArubaSpider", "JzArubaSpider", "NobaArubaSpider", "ColdwellBankerArubaSpider", "KWArubaSpider", "MpgArubaSpider", "RemaxArubaSpider", "SiteBlockedError", "SpiderStats", "WeichertArubaSpider"]
