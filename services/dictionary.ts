// Medical and PSL aesthetic terminology mapping from English to Vietnamese
export const featureDictionary: Record<string, string> = {
  // Front Profile Sections
  "Front: Forehead / Upper Third": "Chính diện: Trán / Tầng mặt trên",
  "Front: Eyes & Brows": "Chính diện: Mắt & Chân mày",
  "Front: Midface / Nose Region": "Chính diện: Tầng mặt giữa / Mũi",
  "Front: Mouth / Lower Midface": "Chính diện: Miệng / Dưới mặt giữa",
  "Front: Chin & Jaw / Lower Third": "Chính diện: Cằm & Hàm / Tầng mặt dưới",
  "Front: Overall Balance": "Chính diện: Tỷ lệ tổng thể",
  
  // Side Profile Sections
  "Side: Forehead & Upper Profile": "Nghiêng: Trán & Cấu trúc trên",
  "Side: Orbit & Periorbital Depth": "Nghiêng: Ổ mắt & Vùng quanh mắt",
  "Side: Midface Projection & Nose": "Nghiêng: Độ nhô mặt giữa & Mũi",

  // Front Features
  "Facial thirds proportion": "Tỷ lệ ba phần khuôn mặt (Facial thirds)",
  "Forehead width to height ratio": "Tỷ lệ chiều rộng/chiều cao trán",
  "Bitemporal to Bizygomatic ratio": "Tỷ lệ thái dương/gò má",
  "Interpupillary distance": "Khoảng cách đồng tử (IPD)",
  "Eye space ratio": "Tỷ lệ khoảng cách hai mắt",
  "Palpebral fissure length (Eye aspect ratio)": "Chiều dài khe mi (Tỷ lệ khung mắt)",
  "Canthal tilt": "Độ nghiêng góc mắt (Canthal tilt)",
  "Brow tilt": "Độ nghiêng chân mày",
  "Eyebrows setness": "Độ rậm và độ sâu chân mày",
  "Eye–mouth–eye angle": "Góc mắt - miệng - mắt",
  "Intercanthal angle to Jaw frontal angle": "Góc khóe mắt trong / Góc xương hàm trước",
  "Midface ratio": "Tỷ lệ tầng mặt giữa",
  "Nose to Bizygomatic ratio": "Tỷ lệ rộng mũi / gò má",
  "Nose height to width ratio": "Tỷ lệ cao/rộng mũi",
  "Nasal tip projection (nasofrontal angle)": "Độ nhô chóp mũi (Nasal tip projection)",
  "Bony width alar base": "Độ rộng nền cánh mũi",
  "Mouth to nose ratio": "Tỷ lệ miệng / mũi",
  "Lower lips to upper lips ratio": "Tỷ lệ môi dưới / môi trên",
  "Vertical alignment: inner eye → nostril edge": "Trục dọc: khóe mắt trong → viền cánh mũi",
  "Diagonal alignment: outer eye → mouth corner": "Trục chéo: đuôi mắt → khóe miệng",
  "Lower third proportions": "Tỷ lệ tầng mặt dưới",
  "Nose to chin ratio": "Tỷ lệ mũi / cằm",
  "Chin to philtrum ratio": "Tỷ lệ cằm / nhân trung",
  "Bigonial width": "Độ rộng hai góc hàm (Bigonial width)",
  "Lower full face ratio": "Tỷ lệ mặt dưới toàn phần",
  "Neck width": "Độ rộng cổ",
  "Facial width to height ratio": "Tỷ lệ rộng/dài khuôn mặt",
  "Total facial width to height ratio": "Tỷ lệ rộng/dài toàn mặt",
  "Cheekbones setness": "Độ nhô gò má (Cheekbones)",
  "Symmetry": "Độ đối xứng tổng thể",

  // Side Features
  "Forehead Slope Angle": "Góc dốc trán",
  "Glabella / Brow Ridge Depth": "Độ nhô gờ mày (Glabella/Brow ridge)",
  "Nasofrontal Angle": "Góc mũi trán",
  "Orbital Vector Type": "Kiểu vector ổ mắt (Orbital vector)",
  "Eyebrow Position (Lateral View)": "Vị trí chân mày (Góc nghiêng)",
  "Suprameatal Apex Depth": "Độ sâu hố trên nắp nhĩ (Tai)",
  "Lateral Canthal Position": "Vị trí khóe mắt ngoài",
  "Nasal Ridge Profile": "Biên dạng sống mũi",
  "Nasolabial Angle": "Góc môi mũi (Nasolabial angle)",
  "Subnasale Projection (Maxilla)": "Độ nhô hàm trên (Maxilla projection)",
  
  // Other potential keys
  "Yes": "Có",
  "No": "Không"
};

export const translateTerm = (term: string, language: 'en' | 'vi'): string => {
  if (language === 'en') return term;
  return featureDictionary[term] || term; // Return translated term, or original if not found
};
