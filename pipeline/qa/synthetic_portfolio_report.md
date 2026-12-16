# Synthetic portfolio QA report

**Synthetic, illustrative, not representative of any institution.**

Seed 42; 790 LGD master districts; settings in `src/config/synthetic.ts`.

## Rows and exposure by segment

| Segment | Rows | Exposure (₹ crore) | Districts | Min ticket (₹) | Max ticket (₹) |
|---|---:|---:|---:|---:|---:|
| NBFC_MSME | 15,000 | 1,369.88 | 762 | 200,000 | 2,500,000 |
| NBFC_2W | 15,000 | 146.88 | 742 | 60,000 | 150,000 |
| NBFC_CONSUMER | 10,000 | 49.19 | 665 | 20,000 | 100,000 |
| HFC_HOME | 8,000 | 2,587.89 | 656 | 1,500,000 | 6,000,000 |
| GI_MOTOR | 15,000 | 466.26 | 744 | 50,000 | 1,000,000 |
| GI_PROPERTY | 7,000 | 2,698.40 | 639 | 1,000,000 | 10,000,000 |

## Deliberate clusters

- **odisha_coast** (×3, listed districts): 7 districts, 2.7% of group exposure. Baleshwar, Bhadrak, Ganjam, Jagatsinghapur, Kendrapada, Khordha, Puri
- **tamil_nadu_coast** (×3, listed districts): 8 districts, 7.3% of group exposure. Chennai, Cuddalore, Kancheepuram, Nagapattinam, Thiruvallur, Viluppuram, Chengalpattu, Mayiladuthurai
- **heat_belt** (×2, heat score > 70 in Uttar Pradesh, Rajasthan): 71 districts, 17.7% of group exposure. Ajmer, Alwar, Baran, Barmer, Bharatpur, Bhilwara, Bikaner, Bundi, Chittorgarh, Churu, Dausa, Dholpur, Ganganagar, Hanumangarh, Jaipur, Jaisalmer, Jhalawar, Jhunjhunu, Jodhpur, Karauli, Kota, Nagaur, Sawai Madhopur, Sikar, Tonk, Agra, Aligarh, Prayagraj, Auraiya, Banda, Bulandshahr, Chitrakoot, Etah, Etawah, Farrukhabad, Fatehpur, Firozabad, Gautam Buddha Nagar, Ghaziabad, Hamirpur, Jalaun, Jaunpur, Jhansi, Kannauj, Kanpur Dehat, Kanpur Nagar, Kaushambi, Lalitpur, Lucknow, Hathras, Mahoba, Mainpuri, Mathura, Mirzapur, Pratapgarh, Rae Bareli, Bhadohi, Sonbhadra, Unnao, Varanasi, Pratapgarh, Kasganj, Amethi, Hapur, Deeg, Didwana-Kuchaman, Khairthal-Tijara, Phalodi, Beawar, Balotra, Kotputli-Behror

## Top 10 districts by exposure, per entity

- **NBFC:** Jaipur (Rajasthan) 14.3 cr; Ganjam (Odisha) 12.6 cr; Pune (Maharashtra) 11.2 cr; Prayagraj (Uttar Pradesh) 10.7 cr; Chennai (Tamil Nadu) 9.6 cr; Ahmedabad (Gujarat) 9.4 cr; Sikar (Rajasthan) 9.4 cr; Cuddalore (Tamil Nadu) 9.2 cr; North 24 Parganas (West Bengal) 9.0 cr; Jodhpur (Rajasthan) 8.9 cr
- **HFC:** Chennai (Tamil Nadu) 161.1 cr; Mumbai Suburban (Maharashtra) 110.7 cr; Kolkata (West Bengal) 66.1 cr; Mumbai (Maharashtra) 44.8 cr; Bengaluru Urban (Karnataka) 44.1 cr; North 24 Parganas (West Bengal) 40.2 cr; Ghaziabad (Uttar Pradesh) 27.2 cr; West (Delhi) 27.2 cr; North East (Delhi) 25.3 cr; Hyderabad (Telangana) 24.2 cr
- **GI:** Chennai (Tamil Nadu) 157.7 cr; Mumbai Suburban (Maharashtra) 124.6 cr; Kolkata (West Bengal) 65.1 cr; Mumbai (Maharashtra) 49.5 cr; Bengaluru Urban (Karnataka) 44.3 cr; North 24 Parganas (West Bengal) 39.4 cr; North East (Delhi) 33.5 cr; Thane (Maharashtra) 30.0 cr; South 24 Parganas (West Bengal) 29.7 cr; Ghaziabad (Uttar Pradesh) 27.4 cr

## Checks

- Districts with any exposure: 781 of 790; with lending: 777
- Aggregated exposure equals loans + policies: True
